"""정식 내부 확증 (PREREG_CONFIRM). X0 확증 후보 3,000개를 동결 구성 A-67로 **한 번** 판정한다.
사용: python run_confirm.py <build5.pkl> <recs.pkl> <저장소 밖 출력 폴더> <저장소 안 요약.json> [--dryrun-test]
이미 출력 폴더에 잠금 파일이 있으면 멈춘다(재실행 금지).
--dryrun-test: 코드 점검용. 확증 묶음 대신 이미 본 탐색 묶음(4차 시험 2,000개)으로 같은 경로를 돌린다. 잠금을 만들지 않는다."""
import hashlib
import json
import os
import pickle
import random
import sys

_here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(_here, ".."))
from xcommon5 import load_recs, splits  # noqa: E402
from judge5 import Config5  # noqa: E402  (criteria5 등록 포함)
import judge4  # noqa: E402
from judge3 import summarize  # noqa: E402
from common4 import Chem, skeleton, distinct_peaks  # noqa: E402
from rdkit import DataStructs  # noqa: E402
from rdkit.Chem import rdFingerprintGenerator  # noqa: E402
from rdkit.ML.Cluster import Butina  # noqa: E402
from rdkit.Chem.Scaffolds import MurckoScaffold  # noqa: E402
from scipy.stats import beta  # noqa: E402

FROZEN = json.load(open(os.path.join(_here, "FREEZE.json")))
CONFIG = FROZEN["config"]
sha_f = lambda p: hashlib.sha256(open(p, "rb").read()).hexdigest()


def cp_lower(x, n):
    return 0.0 if x == 0 else float(beta.ppf(0.05, x, n - x + 1))


def cp_upper(x, n):
    return 1.0 if x == n else float(beta.ppf(0.95, x + 1, n - x))


def main(pkl, cache, outdir, summ, dry=False):
    lock = os.path.join(outdir, "CONFIRM_RAN.lock")
    if os.path.exists(lock) and not dry:
        sys.exit("이미 실행됨: 재실행 금지")
    gates = {"build_sha_matches_freeze": sha_f(pkl) == FROZEN["build5_pkl_sha256"],
             "code_sha_matches_freeze": all(sha_f(os.path.join(_here, "..", f)) == h for f, h in FROZEN["code_sha256"].items())}
    if not all(gates.values()):
        sys.exit(f"동결 불일치: {gates}")
    if not dry:
        open(lock, "w").write("ran\n")
    d = pickle.load(open(pkl, "rb"))
    recs = load_recs(None, cache)
    S = splits(recs)
    SET = "test" if dry else "confirm"
    ids = [recs[i][0] for _, i in S["confirm"]]
    gates["confirm_ids_sha_matches_X0"] = hashlib.sha256(("\n".join(ids) + "\n").encode()).hexdigest() == FROZEN["confirm_ids_sha256"]
    # 누수 (G1)
    train_sk, train_key = set(), set()
    for rid, key, mol, sh, me, ob in recs:
        sk = skeleton(key)
        if sh and rid not in S["excluded"] and sk not in S["held"] and sk not in S["reserve"]:
            train_sk.add(sk); train_key.add(key)
    conf = [(recs[i][0], recs[i][1], recs[i][2], recs[i][3], recs[i][4], recs[i][5]) for _, i in S[SET]]
    leak = {"confirm_x_train_skeleton": sum(1 for c in conf if skeleton(c[1]) in train_sk),
            "confirm_x_held_skeleton(1-4차)": sum(1 for c in conf if skeleton(c[1]) in S["held"]),
            "confirm_x_train_inchikey": sum(1 for c in conf if c[1] in train_key)}
    gates["G1_leak_zero"] = all(v == 0 for v in leak.values())
    # 판정
    cfg = Config5(CONFIG, d)
    rs = [judge4.judge_one(cfg, rid, mol, sh, me, ob) for rid, key, mol, sh, me, ob in conf]
    s = summarize(rs)
    gates["G2_record_errors_zero"] = len(s["record_errors"]) == 0
    en = [p for r in rs for p in r["pairs"] if p["kind"] == "거울상"]
    gates["G3_enantiomer_all_conditional"] = all(
        p["verdict"] == ("가를 수 없음(방법상 불가)" if p["solvent_ok"] else "보류(조건 미확인)") for p in en)
    x, n = s["Q1_X_consistent"], s["Q1_X_eligible"]
    dx, dn = s["Q2_danger_compounds"], s["Q2_compounds_with_data_pairs"]
    cq = {"CQ1": {"consistent": x, "eligible": n, "rate": x / n, "lower95": cp_lower(x, n), "pass": cp_lower(x, n) >= 0.90},
          "CQ2": {"danger": dx, "denominator": dn, "upper95": cp_upper(dx, dn), "pass": cp_upper(dx, dn) <= 0.05},
          "CQ3": {"coverage": s["Q3_coverage"], "separated": s["Q3_separated"], "not_separable": s["Q3_not_separable"],
                  "pairs": s["Q3_non_enantiomer_pairs"], "pass": (s["Q3_coverage"] or 0) >= 0.10}}
    # CQ4 군집
    fg = rdFingerprintGenerator.GetMorganGenerator(radius=2, fpSize=2048)
    el = [(r, c) for r, c in zip(rs, conf) if r["eligible"]]
    fps = [fg.GetFingerprint(c[2]) for _, c in el]
    dist = []
    for i in range(1, len(fps)):
        sims = DataStructs.BulkTanimotoSimilarity(fps[i], fps[:i])
        dist.extend(1 - v for v in sims)

    def boot(labels, B=2000):
        groups = {}
        for (r, _), g in zip(el, labels):
            groups.setdefault(g, []).append(1 if r["cons"]["consistent"] else 0)
        keys = list(groups)
        rng = random.Random(20261221)
        vals = []
        for _ in range(B):
            pick = [groups[keys[rng.randrange(len(keys))]] for _ in keys]
            tot = sum(len(p) for p in pick)
            vals.append(sum(sum(p) for p in pick) / tot)
        vals.sort()
        cw = sum(sum(v) / len(v) for v in groups.values()) / len(groups)
        # ICC 근사(일원 분산분석)와 설계 효과
        N, k = len(el), len(groups)
        mean = sum(sum(v) for v in groups.values()) / N
        ssb = sum(len(v) * (sum(v) / len(v) - mean) ** 2 for v in groups.values())
        ssw = sum(sum((y - sum(v) / len(v)) ** 2 for y in v) for v in groups.values())
        n0 = (N - sum(len(v) ** 2 for v in groups.values()) / N) / (k - 1) if k > 1 else 1
        msb, msw = ssb / max(k - 1, 1), ssw / max(N - k, 1)
        icc = (msb - msw) / (msb + (n0 - 1) * msw) if (msb + (n0 - 1) * msw) > 0 else 0.0
        mbar = N / k
        return {"clusters": k, "max_size": max(len(v) for v in groups.values()), "lo95_2.5pct": vals[int(0.025 * B)],
                "hi95_97.5pct": vals[int(0.975 * B) - 1], "cluster_weighted_mean": cw, "icc": icc, "deff": 1 + (mbar - 1) * icc}

    cl = Butina.ClusterData(dist, len(fps), 0.4, isDistData=True)
    lab = [0] * len(fps)
    for ci, c in enumerate(cl):
        for j in c:
            lab[j] = ci

    def murcko(m):
        try:
            return MurckoScaffold.MurckoScaffoldSmiles(mol=m) or "(사슬)"
        except Exception:
            return "(실패)"

    cq["CQ4"] = {"butina_0.4": boot(lab), "murcko_sensitivity": boot([murcko(c[2]) for _, c in el])}
    cq["CQ4"]["pass_report_only"] = cq["CQ4"]["butina_0.4"]["lo95_2.5pct"] >= 0.90
    # 유사성 누수 (기술): 확증·탐색 묶음에서 학습 화합물까지 최대 Tanimoto
    tr_fps = [fg.GetFingerprint(m) for rid, key, m, sh, me, ob in recs
              if sh and rid not in S["excluded"] and skeleton(key) not in S["held"] and skeleton(key) not in S["reserve"]]

    def maxsim(mols):
        v = sorted(max(DataStructs.BulkTanimotoSimilarity(fg.GetFingerprint(m), tr_fps)) for m in mols)
        return {"median": v[len(v) // 2], "p90": v[int(0.9 * len(v))], "share_ge_0.8": sum(1 for t in v if t >= 0.8) / len(v)}

    sim = {"confirm": maxsim([c[2] for c in conf]), "test4": maxsim([recs[i][2] for _, i in S["test"]])}
    # 기술: 피크 수 차이 층, 불일치 이유
    strata = {}
    for r in rs:
        if not r["eligible"]:
            continue
        dd = len(r["_obs"]) - len(r["_pkX"])
        key = "0" if dd == 0 else ("<0" if dd < 0 else ">0")
        a, b = strata.get(key, (0, 0))
        strata[key] = (a + int(r["cons"]["consistent"]), b + 1)
    passed = cq["CQ1"]["pass"] and cq["CQ2"]["pass"] and cq["CQ3"]["pass"] and all(gates.values())
    out = {"set": SET, "config": CONFIG, "gates": gates, "leak": leak, "CQ": cq, "pass_CQ1_3_and_gates": passed,
           "similarity_leak_descriptive": sim, "peakcount_strata": strata, "reasons": s["X_inconsistent_reasons"],
           "by_kind": s["by_kind"], "true_abstain": sum(1 for r in rs if not r["eligible"]), "n": len(rs),
           "danger_pairs": [s["danger_pairs"], s["data_pairs"], s["danger_pair_upper95"]]}
    json.dump(out, open(summ, "w"), ensure_ascii=False, indent=1)
    json.dump({"danger_cases": s["danger_cases"],
               "compounds": {r["id"]: [r["eligible"], (r["cons"] or {}).get("consistent"), (r["cons"] or {}).get("reason"),
                                       [p["verdict"] for p in r["pairs"]]] for r in rs}},
              open(os.path.join(outdir, f"{SET}_compounds.json"), "w"), ensure_ascii=False)
    print(json.dumps({k: out[k] for k in ("gates", "leak", "pass_CQ1_3_and_gates")}, ensure_ascii=False))
    print(json.dumps(cq, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:5], dry="--dryrun-test" in sys.argv)

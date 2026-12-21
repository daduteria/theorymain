"""NMR 5차 단계 B: 층별 지표와 시드 안정성 (PLAN.md 4–5절).
사용: python profile5.py <strata.json> <test_B.json 기준> <seed1 test_B.json> <seed2 test_B.json> <출력 폴더>"""
import json, os, random, sys
from collections import Counter
from scipy.stats import beta
from rdkit import Chem
from rdkit.Chem.Scaffolds import MurckoScaffold

VARS = ["cls", "mw", "nC", "fg", "stereo", "ez", "ring", "arom", "sym", "peakdiff", "min_r", "solvent"]
VAR_KO = {"cls": "대표 분류", "mw": "분자량", "nC": "탄소 수", "fg": "작용기(겹침)", "stereo": "입체 중심",
          "ez": "E/Z 이중 결합", "ring": "고리", "arom": "방향족 탄소 비율", "sym": "대칭 등가 탄소 비율",
          "peakdiff": "관측−예측 피크 수", "min_r": "예측기 범위 min_r", "solvent": "용매"}
NMIN = 30


def cp_lower(k, n, a=0.05):
    return None if n == 0 else (0.0 if k == 0 else float(beta.ppf(a, k, n - k + 1)))


def cp_upper(k, n, a=0.05):
    return None if n == 0 else (1.0 if k == n else float(beta.ppf(1 - a, k + 1, n - k)))


def metrics(rs):
    n = len(rs)
    xs = [r for r in rs if r["eligible"]]
    xc = sum(1 for r in xs if r["cons"]["consistent"])
    ne = [(r, p) for r in rs for p in r["pairs"] if p["kind"] != "거울상"]
    dp = [(r, p) for r, p in ne if r["eligible"] and p["eligible"]]
    dang = {r["id"] for r, p in dp if p["cons"]["consistent"] and not r["cons"]["consistent"]}
    cdp = {r["id"] for r, p in dp}
    vc = Counter(p["verdict"] for r in rs for p in r["pairs"])
    sep, ns = (sum(1 for r, p in ne if p["verdict"] == v) for v in ("가름", "가를 수 없음"))
    reasons = Counter()
    for r in xs:
        if not r["cons"]["consistent"]:
            t = r["cons"]["reason"]
            reasons["우연 겹침 확률 낮음" if t.startswith("우연 겹침") else t] += 1
    return {
        "N": n, "eligible": len(xs), "evaluable": len(xs) / n if n else None,
        "consistent": xc, "Q1": xc / len(xs) if xs else None, "Q1_lo": cp_lower(xc, len(xs)),
        "share": xc / n if n else None,
        "risk_den": len(cdp), "risk_k": len(dang), "risk": len(dang) / len(cdp) if cdp else None,
        "risk_hi": cp_upper(len(dang), len(cdp)),
        "ne_pairs": len(ne), "sep": sep, "ns": ns, "cov": (sep + ns) / len(ne) if ne else None,
        "verdicts": dict(vc), "mismatch": dict(reasons),
    }


def levels(row, v):
    x = row[v]
    return x if isinstance(x, list) else [x]


def main():
    st, base, s1, s2, out = sys.argv[1:6]
    os.makedirs(out, exist_ok=True)
    S = {r["id"]: r for r in json.load(open(st))}
    runs = {name: {r["id"]: r for r in json.load(open(p))} for name, p in
            (("seed20261221", base), ("seed1", s1), ("seed2", s2))}
    ids = list(runs["seed20261221"])
    assert all(set(ids) == set(R) for R in runs.values())
    # 시드 간 화합물·쌍 판정 변화
    flip_c, flip_p, elig_diff = set(), set(), 0
    for i in ids:
        rr = [R[i] for R in runs.values()]
        if len({r["eligible"] for r in rr}) > 1:
            elig_diff += 1
        if all(r["eligible"] for r in rr) and len({r["cons"]["consistent"] for r in rr}) > 1:
            flip_c.add(i)
        for k in range(len(rr[0]["pairs"])):
            if len({r["pairs"][k]["verdict"] for r in rr}) > 1:
                flip_p.add((i, k))
    res = {"overall": {}, "strata": {}, "seed": {}}
    for name, R in runs.items():
        res["overall"][name] = metrics(list(R.values()))
    res["seed"] = {"eligibility_differs": elig_diff, "consistency_flips": len(flip_c),
                   "consistency_flip_den": sum(1 for i in ids if all(R[i]["eligible"] for R in runs.values())),
                   "pair_verdict_flips": len(flip_p),
                   "pairs_total": sum(len(runs["seed20261221"][i]["pairs"]) for i in ids)}
    for v in VARS:
        groups = {}
        for i in ids:
            for lv in levels(S[i], v):
                groups.setdefault(lv, []).append(i)
        res["strata"][v] = {}
        for lv, g in sorted(groups.items(), key=lambda kv: -len(kv[1])):
            m = {name: metrics([R[i] for i in g]) for name, R in runs.items()}
            q = [m[n]["Q1"] for n in m if m[n]["Q1"] is not None]
            b = m["seed20261221"]
            b["seed_Q1_range"] = (max(q) - min(q)) if q else None
            b["seed_flips"] = sum(1 for i in g if i in flip_c)
            b["seed_pair_flips"] = sum(1 for (i, k) in flip_p if i in set(g))
            b["small"] = b["N"] < NMIN
            b["weak"] = (not b["small"]) and ((b["Q1_lo"] is not None and b["Q1_lo"] < 0.85) or
                                             (b["risk_hi"] is not None and b["risk_hi"] > 0.10) or
                                             (b["evaluable"] is not None and b["evaluable"] < 0.5))
            b["seed_unstable"] = b["seed_Q1_range"] is not None and b["seed_Q1_range"] >= 0.03 and not b["small"]
            b["Q1_by_seed"] = {n: m[n]["Q1"] for n in m}
            res["strata"][v][lv] = b
    # 군집 재표집(PLAN: InChIKey 앞 14자) + 사후: Murcko 골격
    R0 = runs["seed20261221"]
    elig = [i for i in ids if R0[i]["eligible"]]

    def boot(key):
        cl = {}
        for i in elig:
            cl.setdefault(key(i), []).append(R0[i]["cons"]["consistent"])
        cls = list(cl.values())
        rng = random.Random(20261221)
        vals = []
        for _ in range(1000):
            smp = [cls[rng.randrange(len(cls))] for _ in cls]
            k = sum(sum(c) for c in smp)
            n = sum(len(c) for c in smp)
            vals.append(k / n)
        vals.sort()
        return {"clusters": len(cls), "lo95": vals[24], "hi95": vals[974]}

    def murcko(i):
        m = Chem.MolFromSmiles(R0[i]["smiles"])
        try:
            return Chem.MolToSmiles(MurckoScaffold.GetScaffoldForMol(m)) or "사슬"
        except Exception:
            return "실패:" + i

    res["cluster_boot"] = {"inchikey14": boot(lambda i: S[i]["skel"]), "murcko_posthoc": boot(murcko)}
    json.dump(res, open(os.path.join(out, "profile_B.json"), "w"), ensure_ascii=False, indent=1, sort_keys=True)
    print(json.dumps(res["seed"], ensure_ascii=False), json.dumps(res["cluster_boot"], ensure_ascii=False))


if __name__ == "__main__":
    main()

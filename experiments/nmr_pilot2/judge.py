"""2차 판정: 방법 능력 → 자격 → 피크 수·짝짓기·우연 겹침 → 쌍 판정 → 기록 검증 → 요약·그림.

사용: python judge.py <build.pkl> <출력 디렉터리> [--compare-pilot1 <1차 results 디렉터리>]
"""
import json
import os
import pickle
import sys
from common2 import alternatives, CONTROLS, canon, distinct_peaks, predicted_peaks, consistency, ROUND
from build import make_smap
from rules import capability, separating_methods, validate_judgment

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

METHOD_ID = "1D-13C-shift"
KIND_EN = {"위치 이성질체": "positional", "호변이성체": "tautomer", "양성자화 상태": "protonation", "거울상": "enantiomer"}
VERDICT_EN = {"가름": "separated", "가를 수 없음": "not separable", "가를 수 없음(방법상 불가)": "not separable (method)",
              "보류": "on hold", "판정 불가": "X does not fit"}
FOCUS = ("20027748", "20032377")      # 1차에서 피크 수 정보를 잃었던 사례


def judge_one(rid, mol, shifts, method, observation, pred, smap, T):
    obs = distinct_peaks(shifts.values())
    pkX, x_ok = predicted_peaks(mol, pred, smap)
    cX = consistency(obs, pkX, T) if x_ok else None
    records = [{"method": method, "observation": observation, "method_id": METHOD_ID, "alt_kind": None,
                "result": ("일치" if cX and cX["consistent"] else "불일치") if x_ok else "보류",
                "candidate_role": "true"}]
    pairs = []
    for kind, A in alternatives(mol):
        p = {"kind": kind, "smiles": canon(A, iso=True)}
        cap = capability(METHOD_ID, kind)
        p["capability"] = cap
        if cap == "원리상 불가":                                   # 1단계: 데이터를 보지 않는다
            p.update(eligible=None, cons=None, verdict="가를 수 없음(방법상 불가)",
                     why=["제안 대조군: " + ", ".join(separating_methods(kind))], expect=None, _peaks=None)
        else:
            pkA, a_ok = predicted_peaks(A, pred, smap)
            cA = consistency(obs, pkA, T) if a_ok else None
            if not (x_ok and a_ok):
                why = []
                if not x_ok:
                    why.append("참 구조 예측이 적용 범위 밖")
                if not a_ok:
                    why.append("대안 예측이 적용 범위 밖")
                verdict = "보류"
            elif not cX["consistent"]:
                verdict, why = "판정 불가", ["참 구조도 실측과 맞지 않음: " + cX["reason"]]
            elif not cA["consistent"]:
                verdict, why = "가름", [cA["reason"]]
            else:
                verdict, why = "가를 수 없음", ["제안 대조군: " + CONTROLS[kind]]
            expect = None
            if x_ok and a_ok:                                        # 10단계: 실험 전 예상
                fake = distinct_peaks(v[0] for v in pkX)
                expect = not consistency(fake, pkA, T)["consistent"]
            p.update(eligible=a_ok, cons=cA, verdict=verdict, why=why, expect=expect, _peaks=[v[0] for v in pkA])
        records.append({"method": method, "observation": observation, "method_id": METHOD_ID, "alt_kind": kind,
                        "result": p["verdict"], "candidate_role": "alternative"})
        pairs.append(p)
    errs = [e for r in records for e in validate_judgment(r)]
    return {"id": rid, "smiles": canon(mol, iso=True), "n_C": sum(1 for a in mol.GetAtoms() if a.GetAtomicNum() == 6),
            "method": method, "eligible": x_ok, "cons": cX, "pairs": pairs, "n_records": len(records),
            "record_errors": errs, "_obs": obs, "_peaksX": [v[0] for v in pkX]}


def plot(res, T, path):
    rows = [("observed (distinct peaks)", res["_obs"], None)]
    rows.append(("X predicted", res["_peaksX"], res["cons"]))
    for p in res["pairs"]:
        if p["_peaks"] is not None:
            rows.append((f"{KIND_EN[p['kind']]}: {VERDICT_EN[p['verdict']]}", p["_peaks"], p["cons"]))
        else:
            rows.append((f"{KIND_EN[p['kind']]}: {VERDICT_EN[p['verdict']]}", [], None))
    fig, axes = plt.subplots(len(rows), 1, figsize=(8, 0.9 * len(rows) + 0.6), sharex=True)
    for ax, (label, sh, c) in zip(axes, rows):
        ax.vlines(sh, 0, 1, color="black" if label.startswith("observed") else "tab:blue", lw=1.2)
        tag = label + f"  n={len(sh)}" if sh else label
        if c is not None:
            tag += f"  M={c['M']:.2f}" if c["M"] is not None else "  (peak count rule)"
            if c.get("merges"):
                tag += f"  merges={c['merges']} P={c['P']:.3g}"
        ax.set_yticks([])
        ax.text(0.01, 0.75, tag, transform=ax.transAxes, fontsize=8)
        ax.set_ylim(0, 1.3)
    axes[-1].set_xlim(230, -5)
    axes[-1].set_xlabel("13C chemical shift (ppm)")
    fig.suptitle(f"nmrshiftdb2 {res['id']}  T={T:.2f}  (pilot 2)", fontsize=9)
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)


def summarize(results):
    xs = [r for r in results if r["eligible"]]
    s1 = sum(1 for r in xs if r["cons"]["consistent"])
    s6 = [{"id": r["id"], "smiles": r["smiles"], "reason": r["cons"]["reason"], "n_obs": r["cons"]["n_obs"],
           "n_pred": r["cons"]["n_pred"]} for r in xs
          if not r["cons"]["consistent"] and (r["cons"]["M"] is None or "겹침" in r["cons"]["reason"])]
    pairs = [(r, p) for r in results for p in r["pairs"]]
    ens = [p for r, p in pairs if p["kind"] == "거울상"]
    data_pairs = [(r, p) for r, p in pairs if p["capability"] != "원리상 불가" and r["eligible"] and p["eligible"]]
    danger = [(r, p) for r, p in data_pairs if p["cons"]["consistent"] and not r["cons"]["consistent"]]
    by_kind = {}
    for r, p in pairs:
        d = by_kind.setdefault(p["kind"], {})
        d[p["verdict"]] = d.get(p["verdict"], 0) + 1
    agree = [(p["expect"], p["verdict"]) for r, p in data_pairs if r["cons"]["consistent"]]
    agree_n = sum(1 for e, v in agree if (e and v == "가름") or ((not e) and v == "가를 수 없음"))
    nrec = sum(r["n_records"] for r in results)
    errs = [(r["id"], e) for r in results for e in r["record_errors"]]
    return {
        "compounds": len(results), "X_eligible": len(xs), "X_consistent": s1,
        "S1_rate": s1 / len(xs) if xs else None,
        "S2_enantiomer_pairs": len(ens),
        "S2_method_impossible": sum(1 for p in ens if p["verdict"] == "가를 수 없음(방법상 불가)"),
        "data_pairs": len(data_pairs), "danger": len(danger),
        "S3_rate": len(danger) / len(data_pairs) if data_pairs else None,
        "danger_cases": [{"id": r["id"], "kind": p["kind"], "alt": p["smiles"], "X_reason": r["cons"]["reason"]} for r, p in danger],
        "S6_rule_hits": s6, "by_kind": by_kind,
        "expect_agree": agree_n, "expect_total": len(agree),
        "records": nrec, "record_errors": errs,
    }


def s5(allres, p1dir):
    """1차에 '가를 수 없음'이던 위치 이성질체 쌍이 이번에 무엇이 됐나"""
    old = {}
    for name in ("main", "ext"):
        for r in json.load(open(os.path.join(p1dir, f"{name}.json"), encoding="utf-8")):
            for p in r["pairs"]:
                old[(r["id"], p["kind"], p["smiles"])] = p["verdict"]
    now = {(r["id"], p["kind"], p["smiles"]): p["verdict"] for r in allres for p in r["pairs"]}
    trans = {}
    for k, v in old.items():
        if k in now:
            t = f"{v} → {now[k]}"
            trans.setdefault(k[1], {}).setdefault(t, 0)
            trans[k[1]][t] += 1
    pos_was_ns = [k for k, v in old.items() if k[1] == "위치 이성질체" and v == "가를 수 없음" and k in now]
    focus = {k[0] + " " + k[2]: f"{old[k]} → {now.get(k)}" for k in old if k[0] in FOCUS and k[1] == "위치 이성질체"}
    return {"matched_pairs": sum(1 for k in old if k in now), "transitions": trans,
            "positional_was_not_separable": len(pos_was_ns),
            "positional_now_separated": sum(1 for k in pos_was_ns if now[k] == "가름"), "focus": focus}


def main(pkl, outdir, p1dir=None):
    d = pickle.load(open(pkl, "rb"))
    pred, T = d["pred"], d["T"]
    smap = make_smap(d["errmap"])
    os.makedirs(os.path.join(outdir, "figures"), exist_ok=True)
    os.makedirs(os.path.join(outdir, "results"), exist_ok=True)
    allres = {}
    for name in ("main", "ext"):
        res = [judge_one(rid, mol, sh, meth, ob, pred, smap, T) for sk, rid, key, mol, sh, meth, ob in d[name]]
        for r in res:
            if name == "main" or r["id"] in FOCUS:
                plot(r, T, os.path.join(outdir, "figures", f"{name}_{r['id']}.png"))
        allres[name] = res
        clean = [{k: v for k, v in r.items() if not k.startswith("_")} | {"pairs": [{k: v for k, v in p.items() if not k.startswith("_")} for p in r["pairs"]]} for r in res]
        json.dump(clean, open(os.path.join(outdir, "results", f"{name}.json"), "w"), ensure_ascii=False, indent=1)
    summ = {"T": T, "main": summarize(allres["main"]), "ext": summarize(allres["ext"]),
            "all": summarize(allres["main"] + allres["ext"]), "build": d["summary"]}
    if p1dir:
        summ["S5"] = s5(allres["main"] + allres["ext"], p1dir)
    json.dump(summ, open(os.path.join(outdir, "results", "summary.json"), "w"), ensure_ascii=False, indent=1)
    show = {k: v for k, v in summ.items() if k != "build"}
    for k in ("main", "ext", "all"):
        show[k] = {a: b for a, b in show[k].items() if a not in ("S6_rule_hits", "danger_cases")}
    print(json.dumps(show, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    a = sys.argv
    main(a[1], a[2], a[a.index("--compare-pilot1") + 1] if "--compare-pilot1" in a else None)

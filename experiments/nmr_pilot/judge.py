"""시험 묶음 판정: 대안 생성 → 자격 → 일치 통계 → 쌍 판정 → 보고서·그림.

사용: python judge.py <build.pkl> <출력 디렉터리>
"""
import json
import os
import pickle
import sys
import numpy as np
from rdkit import Chem
from build import stat_M, make_smap
from common import alternatives, CONTROLS, canon

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

KIND_EN = {"위치 이성질체": "positional", "호변이성체": "tautomer", "양성자화 상태": "protonation", "거울상": "enantiomer"}


def judge_one(rid, mol, filled, pred, smap, T):
    obs = list(filled.values())
    pX = pred.predict(mol)
    x_ok = all(t[1] >= 2 for t in pX.values())
    MX = stat_M(obs, list(pX.values()), smap) if x_ok else None
    pairs = []
    for kind, A in alternatives(mol):
        pA = pred.predict(A)
        assert len(pA) == len(pX), "탄소 수가 다름"
        a_ok = all(t[1] >= 2 for t in pA.values())
        MA = stat_M(obs, list(pA.values()), smap) if a_ok else None
        D = None
        if x_ok and a_ok:
            px = sorted(v[0] for v in pX.values())
            pa = sorted(pA.values(), key=lambda t: t[0])
            D = float(np.mean([abs(a - b[0]) / smap(b) for a, b in zip(px, pa)]))
        if not (x_ok and a_ok):
            why = []
            if not x_ok:
                why.append("참 구조 예측이 적용 범위 밖")
            if not a_ok:
                low = sum(1 for t in pA.values() if t[1] < 2)
                why.append(f"대안 탄소 {low}개가 적용 범위 밖")
            verdict = "보류"
        elif MX > T:
            verdict, why = "판정 불가", ["참 구조도 실측과 맞지 않음"]
        elif MA > T:
            verdict, why = "가름", []
        else:
            verdict, why = "가를 수 없음", [CONTROLS[kind]]
        pairs.append({"kind": kind, "smiles": canon(A, iso=True), "eligible": a_ok, "M": MA, "D": D,
                      "expect_separable": (D > T) if D is not None else None,
                      "verdict": verdict, "why": why, "_pred": sorted(v[0] for v in pA.values())})
    return {"id": rid, "smiles": canon(mol, iso=True), "n_C": len(pX), "eligible": x_ok, "M": MX,
            "x_consistent": (MX <= T) if MX is not None else None, "pairs": pairs,
            "_obs": sorted(obs), "_predX": sorted(v[0] for v in pX.values())}


def plot(res, T, path):
    rows = [("observed", res["_obs"], None), ("X predicted", res["_predX"], res["M"])]
    for p in res["pairs"]:
        rows.append((f"{KIND_EN[p['kind']]}: {p['verdict_en']}", p["_pred"], p["M"]))
    fig, axes = plt.subplots(len(rows), 1, figsize=(8, 0.9 * len(rows) + 0.6), sharex=True)
    for ax, (label, shifts, M) in zip(axes, rows):
        ax.vlines(shifts, 0, 1, color="black" if label == "observed" else "tab:blue", lw=1.2)
        tag = label + (f"  (M={M:.2f})" if M is not None else ("" if label == "observed" else "  (no eligible prediction)"))
        ax.set_yticks([])
        ax.text(0.01, 0.75, tag, transform=ax.transAxes, fontsize=8)
        ax.set_ylim(0, 1.3)
    axes[-1].set_xlim(230, -5)
    axes[-1].set_xlabel("13C chemical shift (ppm)")
    fig.suptitle(f"nmrshiftdb2 {res['id']}  threshold T={T:.2f}", fontsize=9)
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)


VERDICT_EN = {"가름": "separated", "가를 수 없음": "not separable", "보류": "on hold", "판정 불가": "X does not fit"}


def summarize(results, T):
    xs = [r for r in results if r["eligible"]]
    s1 = sum(1 for r in xs if r["x_consistent"])
    pairs = [p for r in results for p in r["pairs"]]
    ens = [p for p in pairs if p["kind"] == "거울상"]
    en_decided = [p for p in ens if p["verdict"] in ("가름", "가를 수 없음")]
    elig_pairs = [(r, p) for r in results for p in r["pairs"] if r["eligible"] and p["eligible"]]
    danger = [(r, p) for r, p in elig_pairs if p["M"] <= T and r["M"] > T]
    non_en = [p for p in pairs if p["kind"] != "거울상"]
    by_kind = {}
    for p in pairs:
        d = by_kind.setdefault(p["kind"], {"가름": 0, "가를 수 없음": 0, "보류": 0, "판정 불가": 0})
        d[p["verdict"]] += 1
    agree = [(p["expect_separable"], p["verdict"]) for r, p in elig_pairs if r["x_consistent"]]
    agree_n = sum(1 for e, v in agree if (e and v == "가름") or ((not e) and v == "가를 수 없음"))
    return {
        "compounds": len(results), "X_eligible": len(xs), "X_consistent": s1,
        "S1_rate": s1 / len(xs) if xs else None,
        "enantiomer_pairs": len(ens), "enantiomer_decided": len(en_decided),
        "enantiomer_separated": sum(1 for p in en_decided if p["verdict"] == "가름"),
        "eligible_pairs": len(elig_pairs), "danger": len(danger),
        "S3_rate": len(danger) / len(elig_pairs) if elig_pairs else None,
        "non_enantiomer_pairs": len(non_en), "by_kind": by_kind,
        "expect_agree": agree_n, "expect_total": len(agree),
    }


def main(pkl, outdir):
    d = pickle.load(open(pkl, "rb"))
    pred, T = d["pred"], d["T"]
    smap = make_smap(d["errmap"])
    os.makedirs(os.path.join(outdir, "figures"), exist_ok=True)
    os.makedirs(os.path.join(outdir, "results"), exist_ok=True)
    allres = {}
    for name in ("main", "ext"):
        res = [judge_one(rid, mol, f, pred, smap, T) for sk, rid, mol, f in d[name]]
        for r in res:
            for p in r["pairs"]:
                p["verdict_en"] = VERDICT_EN[p["verdict"]]
        if name == "main":
            for r in res:
                plot(r, T, os.path.join(outdir, "figures", f"main_{r['id']}.png"))
        allres[name] = res
        clean = [{k: v for k, v in r.items() if not k.startswith("_")} | {"pairs": [{k: v for k, v in p.items() if not k.startswith("_")} for p in r["pairs"]]} for r in res]
        json.dump(clean, open(os.path.join(outdir, "results", f"{name}.json"), "w"), ensure_ascii=False, indent=1)
    summ = {"T": T, "main": summarize(allres["main"], T), "ext": summarize(allres["ext"], T),
            "all": summarize(allres["main"] + allres["ext"], T), "build": d["summary"]}
    json.dump(summ, open(os.path.join(outdir, "results", "summary.json"), "w"), ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in summ.items() if k != "build"}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

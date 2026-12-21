"""X1 결과 집계: 비교군 × 시드 표, 비교군 안 뒤집힘, 예측값 동일성. 사용: python3 x1_report.py <x1 폴더> <출력.json>"""
import glob, json, os, sys
from scipy.stats import beta  # noqa

runs = {}
for p in sorted(glob.glob(os.path.join(sys.argv[1], "*.json"))):
    r = json.load(open(p))
    runs[os.path.basename(p)[:-5]] = r
out = {"runs": {}, "groups": {}, "self_repro": {}}
for k, r in runs.items():
    out["runs"][k] = {"n_train": r["n_train_carbons"], "n_val": r["n_val_carbons"], "n_iter": r["n_iter"], "es": r["do_early_stopping"],
                      **{w: {"pred_sha": v["pred_sha"][:12], "Q1": v["Q1"], "risk": v["risk"], "cov": v["cov"], "reasons": v["reasons"]}
                         for w, v in r["sets"].items()}}
for g in ("G0", "G1", "G2"):
    ks = [k for k in runs if k.startswith(g + "_") and not k.endswith("_rep")]
    gg = {}
    for w in ("dev", "test"):
        C = [runs[k]["sets"][w]["compounds"] for k in ks]
        ids = list(C[0])
        cflip = sum(1 for i in ids if all(c[i][0] for c in C) and len({c[i][1] for c in C}) > 1)
        pflip = sum(1 for i in ids for j in range(len(C[0][i][3])) if len({c[i][3][j] for c in C}) > 1)
        q = [runs[k]["sets"][w]["Q1"] for k in ks]; rk = [runs[k]["sets"][w]["risk"] for k in ks]
        gg[w] = {"seeds": len(ks), "distinct_pred_sha": len({runs[k]["sets"][w]["pred_sha"] for k in ks}),
                 "Q1_range": [min(x[0] for x in q), max(x[0] for x in q)], "Q1_den": q[0][1],
                 "lower_range": [min(x[2] for x in q), max(x[2] for x in q)],
                 "risk_range": [min(x[0] for x in rk), max(x[0] for x in rk)], "risk_den": rk[0][1],
                 "risk_upper_range": [min(x[2] for x in rk), max(x[2] for x in rk)],
                 "compound_flips": cflip, "pair_flips": pflip,
                 "pairs": sum(len(v[3]) for v in C[0].values())}
    out["groups"][g] = gg
for g in ("G0", "G1"):
    a, b = runs.get(f"{g}_s20261221"), runs.get(f"{g}_s20261221_rep")
    if a and b:
        out["self_repro"][g] = all(a["sets"][w]["pred_sha"] == b["sets"][w]["pred_sha"] and
                                   a["sets"][w]["compounds"] == b["sets"][w]["compounds"] for w in ("dev", "test"))
json.dump(out, open(sys.argv[2], "w"), ensure_ascii=False, indent=1, sort_keys=True)
print(json.dumps({"groups": out["groups"], "self": out["self_repro"]}, ensure_ascii=False, indent=0))

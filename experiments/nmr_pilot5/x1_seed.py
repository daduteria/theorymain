"""X1: 시드와 조기 종료 분리 (PREREG_X 3절). 구성 B만.
사용: python x1_seed.py <캐시 recs.pkl> <G0|G1|G2> <seed> <출력 폴더(저장소 밖)> [태그]"""
import hashlib
import json
import os
import pickle
import sys
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor

from xcommon5 import load_recs, splits, hmod
import predictor2
from predictor2 import Predictor2
from build3 import MIN_R, make_smap
from common4 import Hybrid, OverlapModel, distinct_peaks, as_c2, dp_match, skeleton
from build4 import peaks_for
import judge4
from judge3 import summarize

cache, grp, seed, outdir = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
tag = sys.argv[5] if len(sys.argv) > 5 else ""
recs = load_recs(None, cache)
S = splits(recs)
held, reserve, excluded = S["held"], S["reserve"], S["excluded"]

p2 = Predictor2()
Xv, yv, n_val_rec = [], [], 0
for rid, key, mol, sh, method, obs in recs:
    sk = skeleton(key)
    if not sh or rid in excluded or sk in held or sk in reserve:
        continue
    if grp == "G2" and hmod("NMP5-VAL", sk, 10) == 0:
        p2.scope.add(mol, sh)                     # 적용 범위 표시는 G0과 같게 둔다
        f = predictor2.features(mol)
        for j, v in sh.items():
            Xv.append(f[j]); yv.append(v)
        n_val_rec += 1
        continue
    p2.add(mol, sh)

p2.scope.freeze()
X, y = np.array(p2._X), np.array(p2._y)
p2._X = p2._y = None
kw = dict(loss="absolute_error", max_iter=600, learning_rate=0.1, max_leaf_nodes=63, random_state=seed)
if grp == "G0":
    m = HistGradientBoostingRegressor(**kw); m.fit(X, y)
elif grp == "G1":
    m = HistGradientBoostingRegressor(early_stopping=False, **kw); m.fit(X, y)
else:
    m = HistGradientBoostingRegressor(early_stopping=True, **kw); m.fit(X, y, X_val=np.array(Xv), y_val=np.array(yv))
p2.model = m
pred = Hybrid(p2)

# 보정 (build4와 같은 절차, P2·dia4·d만)
res = {}
for sk, i in S["cal"]:
    mol, sh = recs[i][2], recs[i][3]
    p = pred.predict(mol)
    for j, v in sh.items():
        val, r, n, cls = p[j]
        if r >= MIN_R["P2"]:
            res.setdefault((r, cls), []).append(abs(v - val)); res.setdefault((r, "*"), []).append(abs(v - val))
em = {k: float(np.mean(v)) for k, v in res.items() if k[1] == "*"}
em.update({k: float(np.mean(v)) for k, v in res.items() if k[1] != "*" and len(v) >= 30})
smap = make_smap(em)
model = OverlapModel()
for sk, i in S["cal"]:
    mol, sh = recs[i][2], recs[i][3]
    pk, ok, _ = peaks_for("dia4", mol, pred, smap, MIN_R["P2"])
    if ok:
        model.add(mol, pk, sh)
Ms = []
for sk, i in S["cal"]:
    mol, sh = recs[i][2], recs[i][3]
    pk, ok, _ = peaks_for("dia4", mol, pred, smap, MIN_R["P2"])
    if not ok:
        continue
    obs = distinct_peaks(sh.values())
    if len(obs) > len(pk):
        continue
    c, _ = dp_match(obs, as_c2(pk)); Ms.append(c / len(pk))
T = float(np.percentile(Ms, 95))

cfg = judge4.Config("B", {"preds": {"P2": pred}, "errmaps": {"P2": em}, "models": {"B": model}, "T": {"B": T}})
out = {"group": grp, "seed": seed, "tag": tag, "n_train_carbons": int(len(y)), "n_val_carbons": len(yv),
       "n_val_records": n_val_rec, "n_iter": int(m.n_iter_), "do_early_stopping": bool(getattr(m, "do_early_stopping_", False)),
       "T": T, "sets": {}}
for which in ("dev", "test"):
    rows = [(recs[i][0], recs[i][2], recs[i][3], recs[i][4], recs[i][5]) for _, i in S[which]]
    rs = [judge4.judge_one(cfg, rid, mol, sh, me, ob) for rid, mol, sh, me, ob in rows]
    h = hashlib.sha256(json.dumps([[r["_pkX"], [p.get("_pk") for p in r["pairs"]]] for r in rs]).encode()).hexdigest()
    s = summarize(rs)
    comp = {r["id"]: [r["eligible"], (r["cons"] or {}).get("consistent"), (r["cons"] or {}).get("reason"),
                      [p["verdict"] for p in r["pairs"]]] for r in rs}
    out["sets"][which] = {"pred_sha": h, "Q1": [s["Q1_X_consistent"], s["Q1_X_eligible"], s["Q1_lower95"]],
                          "risk": [s["Q2_danger_compounds"], s["Q2_compounds_with_data_pairs"], s["Q2_upper95"]],
                          "cov": [s["Q3_separated"], s["Q3_not_separable"], s["Q3_non_enantiomer_pairs"]],
                          "reasons": s["X_inconsistent_reasons"], "compounds": comp}
name = f"{grp}_s{seed}{('_' + tag) if tag else ''}.json"
json.dump(out, open(os.path.join(outdir, name), "w"), ensure_ascii=False)
print(name, out["n_train_carbons"], out["n_iter"], out["do_early_stopping"], {w: (v["Q1"], v["risk"][:2]) for w, v in out["sets"].items()})

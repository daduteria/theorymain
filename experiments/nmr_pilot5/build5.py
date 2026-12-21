"""Track A 준비 (PREREG_A 1절): G1 예측기(조기 종료 끔, 예약 골격 제외, 시드 20261221) + 오차 지도 +
피크 규칙(dia4, dia5)별 겹침 모형과 T. x1_seed.py G1과 같은 절차.
사용: python build5.py <recs.pkl> <출력.pkl(저장소 밖)> [seed]"""
import pickle
import sys
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor

from xcommon5 import load_recs, splits
from predictor2 import Predictor2
from build3 import MIN_R, make_smap
from common4 import Hybrid, OverlapModel, distinct_peaks, as_c2, dp_match, skeleton
from build4 import peaks_for
from arules5 import make_peaks5

cache, out = sys.argv[1], sys.argv[2]
seed = int(sys.argv[3]) if len(sys.argv) > 3 else 20261221
recs = load_recs(None, cache)
S = splits(recs)
held, reserve, excluded = S["held"], S["reserve"], S["excluded"]
p2 = Predictor2()
for rid, key, mol, sh, method, obs in recs:
    sk = skeleton(key)
    if not sh or rid in excluded or sk in held or sk in reserve:
        continue
    p2.add(mol, sh)
p2.scope.freeze()
X, y = np.array(p2._X), np.array(p2._y)
p2._X = p2._y = None
m = HistGradientBoostingRegressor(loss="absolute_error", max_iter=600, learning_rate=0.1, max_leaf_nodes=63,
                                  random_state=seed, early_stopping=False)
m.fit(X, y)
p2.model = m
pred = Hybrid(p2)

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


def pk_rule(rule, mol):
    if rule == "dia5":
        return make_peaks5(mol, pred, smap, MIN_R["P2"])
    return peaks_for("dia4", mol, pred, smap, MIN_R["P2"])


models, Ts = {}, {}
for rule in ("dia4", "dia5"):
    model, Ms = OverlapModel(), []
    for sk, i in S["cal"]:
        mol, sh = recs[i][2], recs[i][3]
        pk, ok, _ = pk_rule(rule, mol)
        if not ok:
            continue
        model.add(mol, pk, sh)
        obs = distinct_peaks(sh.values())
        if len(obs) <= len(pk):
            c, _ = dp_match(obs, as_c2(pk)); Ms.append(c / len(pk))
    models[rule], Ts[rule] = model, float(np.percentile(Ms, 95))
pickle.dump({"pred": pred, "em": em, "models": models, "T": Ts, "seed": seed, "n_train_carbons": int(len(y)),
             "n_iter": int(m.n_iter_)}, open(out, "wb"))
print("train carbons", len(y), "n_iter", m.n_iter_, "T", Ts)

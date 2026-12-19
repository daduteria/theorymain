"""나누기 → 예측기 학습 → 오차 지도 → 문턱 T. 결과를 pickle로 저장한다.

사용: python build.py <nmrshiftdb2withsignals.sd> <출력.pkl>
"""
import pickle
import random
import sys
import json
import numpy as np
from common import (read_records, skeleton, fill_by_symmetry, eligible_mol, alternatives,
                    Predictor)

SEED = 20261220
N_CAL, N_MAIN, N_EXT = 1000, 20, 300


def stat_M(obs, pred, smap):
    """정렬 짝짓기 일치 통계. obs: [이동], pred: [(값, r, n, 종류)]"""
    o = sorted(obs)
    p = sorted(pred, key=lambda t: t[0])
    return float(np.mean([abs(oi - pi[0]) / smap(pi) for oi, pi in zip(o, p)]))


def make_smap(errmap):
    def smap(p):
        _, r, _, cls = p
        return errmap.get((r, cls), errmap[(r, "*")])
    return smap


def main(path, out):
    recs = list(read_records(path))
    print("레코드(파싱 성공):", len(recs))
    by_skel = {}
    for i, (rid, key, mol, sh) in enumerate(recs):
        by_skel.setdefault(skeleton(key), []).append(i)
    skels = sorted(by_skel)
    random.Random(SEED).shuffle(skels)

    need = N_CAL + N_MAIN + N_EXT
    chosen = []  # (skeleton, record index, filled shifts)
    for sk in skels:
        if len(chosen) >= need:
            break
        for i in by_skel[sk]:
            rid, key, mol, sh = recs[i]
            if not sh or not eligible_mol(mol):
                continue
            filled = fill_by_symmetry(mol, sh)
            if filled is None:
                continue
            if not alternatives(mol):
                continue
            chosen.append((sk, i, filled))
            break
    cal, main_t, ext = chosen[:N_CAL], chosen[N_CAL:N_CAL + N_MAIN], chosen[N_CAL + N_MAIN:need]
    held = {c[0] for c in chosen}
    print("보정/주/확장:", len(cal), len(main_t), len(ext))

    pred = Predictor()
    ntrain = 0
    for rid, key, mol, sh in recs:
        if sh and skeleton(key) not in held:
            pred.add(mol, sh)
            ntrain += 1
    pred.freeze()
    print("학습 레코드:", ntrain)

    # 오차 지도
    res = {}
    for sk, i, filled in cal:
        mol = recs[i][2]
        p = pred.predict(mol)
        for j, v in filled.items():
            val, r, n, cls = p[j]
            if r >= 2:
                res.setdefault((r, cls), []).append(abs(v - val))
                res.setdefault((r, "*"), []).append(abs(v - val))
    errmap = {}
    for r in (2, 3, 4):
        errmap[(r, "*")] = float(np.mean(res.get((r, "*"), [np.nan])))
    for k, v in res.items():
        if k[1] != "*" and len(v) >= 30:
            errmap[k] = float(np.mean(v))
    smap = make_smap(errmap)

    # 문턱 T
    Ms, n_inelig = [], 0
    for sk, i, filled in cal:
        mol = recs[i][2]
        p = pred.predict(mol)
        if any(t[1] < 2 for t in p.values()):
            n_inelig += 1
            continue
        Ms.append(stat_M(list(filled.values()), list(p.values()), smap))
    T = float(np.percentile(Ms, 95))
    print("보정: 자격 통과", len(Ms), "보류", n_inelig, "T =", round(T, 3))

    errtab = {f"r{k[0]}/{k[1]}": {"MAE": round(v, 3), "n": len(res.get(k, []))} for k, v in sorted(errmap.items(), key=str)}
    summary = {"records": len(recs), "train": ntrain, "cal": len(cal), "main": len(main_t), "ext": len(ext),
               "cal_eligible": len(Ms), "cal_ineligible": n_inelig, "T": T,
               "M_cal_median": float(np.median(Ms)), "errmap": errtab}
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    keep = lambda lst: [(sk, recs[i][0], recs[i][2], f) for sk, i, f in lst]
    with open(out, "wb") as fh:
        pickle.dump({"pred": pred, "errmap": errmap, "T": T, "summary": summary,
                     "main": keep(main_t), "ext": keep(ext)}, fh)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

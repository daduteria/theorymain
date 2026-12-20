"""4차 준비 (사전등록 2·3절): 나누기 → 누수 검사 → 예측기 → 오차 지도 → 겹침 모델 두 종 → 구성별 T.

사용: python build4.py <sd 파일> <출력.pkl>
개발 묶음(3차 시험 묶음, 결과 공개됨)과 새 시험 묶음을 함께 만든다. 판정은 judge4.py --set dev|test.
"""
import json
import os
import pickle
import random
import sys
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "nmr_pilot3"))
from build3 import select, make_smap, POSTHOC15, MIN_R  # noqa: E402
from predictor2 import Predictor2  # noqa: E402
from common4 import (read_records2, skeleton, distinct_peaks, make_peaks, make_peaks4, as_c2, dp_match,  # noqa: E402
                     OverlapModel, OverlapModelZ, Hybrid)

SEED = 20261220
N_CAL, N_MAIN, N_EXT, N_P3, N_TEST = 1000, 20, 300, 1000, 2000
# 구성: (예측기, 갈림 규칙, 겹침 모델)
CONFIGS = {"A": ("P2", "dia3", "d"), "B": ("P2", "dia4", "d"), "C": ("P2", "dia4", "z"), "D": ("P1", "dia4", "d")}
MAIN = "B"


def peaks_for(cfg_dia, mol, pred, smap, min_r):
    if cfg_dia == "dia3":
        pk, ok = make_peaks(mol, pred, smap, min_r, True)
        return pk, ok, []
    return make_peaks4(mol, pred, smap, min_r)


def main(path, out):
    recs = list(read_records2(path))
    excluded = {r[0] for r in recs if r[4]["provenance"] == "program-tagged"}
    by_skel = {}
    for i, rec in enumerate(recs):
        by_skel.setdefault(skeleton(rec[1]), []).append(i)
    skels = sorted(by_skel)
    random.Random(SEED).shuffle(skels)
    need = N_CAL + N_MAIN + N_EXT
    sel1 = select(recs, by_skel, skels, set(), need)
    sel2 = select(recs, by_skel, skels, excluded, need)
    used = {sk for sk, _ in sel1} | {sk for sk, _ in sel2}
    dev = select(recs, by_skel, skels, excluded, N_P3, skip=frozenset(used))          # 3차 시험 묶음
    used |= {sk for sk, _ in dev}
    test = select(recs, by_skel, skels, excluded, N_TEST, skip=frozenset(used))       # 새 시험 묶음
    cal = sel2[:N_CAL]
    held = used | {sk for sk, _ in test}

    p2 = Predictor2()
    train_keys, train_sk = set(), set()
    for rid, key, mol, sh, method, obs in recs:
        if sh and rid not in excluded and skeleton(key) not in held:
            p2.add(mol, sh)
            train_keys.add(key)
            train_sk.add(skeleton(key))
    p2.freeze()
    preds = {"P1": p2.scope, "P2": Hybrid(p2)}

    test_sk = {sk for sk, _ in test}
    test_keys = {recs[i][1] for _, i in test}
    leak = {"test∩train_skeleton": len(test_sk & train_sk), "test∩pilot123_skeleton": len(test_sk & used),
            "test∩train_inchikey": len(test_keys & train_keys)}
    print("누수 검사:", leak, flush=True)

    errmaps, smaps = {}, {}
    for pn, pred in preds.items():
        res = {}
        for sk, i in cal:
            mol, sh = recs[i][2], recs[i][3]
            p = pred.predict(mol)
            for j, v in sh.items():
                val, r, n, cls = p[j]
                if r >= MIN_R[pn]:
                    res.setdefault((r, cls), []).append(abs(v - val))
                    res.setdefault((r, "*"), []).append(abs(v - val))
        em = {k: float(np.mean(v)) for k, v in res.items() if k[1] == "*"}
        em.update({k: float(np.mean(v)) for k, v in res.items() if k[1] != "*" and len(v) >= 30})
        errmaps[pn], smaps[pn] = em, make_smap(em)

    models = {}
    for c, (pn, dia, ov) in CONFIGS.items():
        model = OverlapModel() if ov == "d" else OverlapModelZ()
        for sk, i in cal:
            mol, sh = recs[i][2], recs[i][3]
            pk, ok, _ = peaks_for(dia, mol, preds[pn], smaps[pn], MIN_R[pn])
            if ok:
                model.add(mol, pk, sh)
        models[c] = model
    T, Tinfo = {}, {}
    for c, (pn, dia, ov) in CONFIGS.items():
        Ms, viol, n_ok = [], 0, 0
        for sk, i in cal:
            mol, sh = recs[i][2], recs[i][3]
            pk, ok, _ = peaks_for(dia, mol, preds[pn], smaps[pn], MIN_R[pn])
            if not ok:
                continue
            n_ok += 1
            obs = distinct_peaks(sh.values())
            if len(obs) > len(pk):
                viol += 1
                continue
            cst, _ = dp_match(obs, as_c2(pk))
            Ms.append(cst / len(pk))
        T[c] = float(np.percentile(Ms, 95))
        Tinfo[c] = {"cal_eligible": n_ok, "peakcount_violation": viol, "T": T[c]}
        print("구성", c, Tinfo[c], flush=True)
    summary = {"records": len(recs), "excluded_program_tagged": len(excluded), "train_records": len(train_keys),
               "cal": len(cal), "dev": len(dev), "test": len(test), "leak": leak, "T": Tinfo,
               "errmap": {pn: {f"r{k[0]}/{k[1]}": round(v, 3) for k, v in sorted(em.items(), key=str)} for pn, em in errmaps.items()},
               "overlap_model": {c: m.table() for c, m in models.items()}}
    rows = lambda lst: [(sk,) + tuple(recs[i]) for sk, i in lst]
    post = [(skeleton(recs[i][1]),) + tuple(recs[i]) for _, i in cal if recs[i][0] in POSTHOC15]
    with open(out, "wb") as fh:
        pickle.dump({"preds": preds, "errmaps": errmaps, "models": models, "T": T, "summary": summary,
                     "dev": rows(dev), "test": rows(test), "posthoc": post}, fh)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

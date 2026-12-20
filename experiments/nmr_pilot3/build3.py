"""3차 준비 (사전등록 2·3절): 나누기 → 누수 검사 → 예측기 P1·P2 → 오차 지도 → 겹침 모델 → 구성별 문턱 T.

사용: python build3.py <sd 파일> <출력.pkl>
"""
import json
import pickle
import random
import sys
import numpy as np
from common3 import (read_records2, skeleton, fill_by_symmetry, eligible_mol, alternatives, distinct_peaks,
                     make_peaks, as_c2, dp_match, OverlapModel, Hybrid)
from predictor2 import Predictor2

SEED = 20261220
N_CAL, N_MAIN, N_EXT, N_TEST = 1000, 20, 300, 1000
CONFIGS = {1: ("P1", "R1"), 2: ("P1", "R2"), 3: ("P1", "R3"), 4: ("P2", "R2"), 5: ("P2", "R3")}
MIN_R = {"P1": 2, "P2": 1}
POSTHOC15 = ["10016909", "10009031", "20230318", "20200068", "10008962", "20209306", "20028562", "10008951",
             "10006312", "10009154", "20200210", "20180001", "20224185", "11093", "20200930"]


def make_smap(errmap):
    def smap(p):
        _, r, _, cls = p
        return errmap.get((r, cls), errmap[(r, "*")])
    return smap


def select(recs, by_skel, skels, excluded, need, skip=frozenset()):
    chosen = []
    for sk in skels:
        if len(chosen) >= need:
            break
        if sk in skip:
            continue
        for i in by_skel[sk]:
            rid, key, mol, sh, method, obs = recs[i]
            if rid in excluded or not sh or not eligible_mol(mol):
                continue
            if fill_by_symmetry(mol, sh) is None or not alternatives(mol):
                continue
            chosen.append((sk, i))
            break
    return chosen


def main(path, out):
    recs = list(read_records2(path))
    excluded = {r[0] for r in recs if r[4]["provenance"] == "program-tagged"}
    by_skel = {}
    for i, rec in enumerate(recs):
        by_skel.setdefault(skeleton(rec[1]), []).append(i)
    skels = sorted(by_skel)
    random.Random(SEED).shuffle(skels)
    need = N_CAL + N_MAIN + N_EXT
    sel1 = select(recs, by_skel, skels, set(), need)           # 1차 (출처 불분명 포함)
    sel2 = select(recs, by_skel, skels, excluded, need)        # 2차 주 분석
    used = {sk for sk, _ in sel1} | {sk for sk, _ in sel2}
    test = select(recs, by_skel, skels, excluded, N_TEST, skip=frozenset(used))
    cal = sel2[:N_CAL]
    regress = sel2[N_CAL:need]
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
    leak = {"test∩train_skeleton": len(test_sk & train_sk), "test∩pilot12_skeleton": len(test_sk & used),
            "test∩train_inchikey": len(test_keys & train_keys)}
    print("누수 검사:", leak)

    errmaps, smaps, models, T, Tinfo = {}, {}, {}, {}, {}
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
        model = OverlapModel()
        for sk, i in cal:
            mol, sh = recs[i][2], recs[i][3]
            pk, ok = make_peaks(mol, pred, smaps[pn], MIN_R[pn], True)
            if ok:
                model.add(mol, pk, sh)
        models[pn] = model
    for c, (pn, rn) in CONFIGS.items():
        Ms, viol, n_ok = [], 0, 0
        for sk, i in cal:
            mol, sh = recs[i][2], recs[i][3]
            pk, ok = make_peaks(mol, preds[pn], smaps[pn], MIN_R[pn], rn == "R3")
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
        Tinfo[c] = {"cal_eligible": n_ok, "peakcount_violation": viol, "T": T[c], "M_median": float(np.median(Ms))}
    summary = {"records": len(recs), "excluded_program_tagged": len(excluded), "train_records": len(train_keys),
               "cal": len(cal), "test": len(test), "regress": len(regress), "leak": leak, "T": Tinfo,
               "errmap": {pn: {f"r{k[0]}/{k[1]}": round(v, 3) for k, v in sorted(em.items(), key=str)} for pn, em in errmaps.items()},
               "overlap_model": {pn: m.table() for pn, m in models.items()}}
    print(json.dumps({k: v for k, v in summary.items() if k != "overlap_model"}, ensure_ascii=False, indent=1))
    rows = lambda lst: [(sk,) + tuple(recs[i]) for sk, i in lst]
    post = [(skeleton(recs[i][1]),) + tuple(recs[i]) for _, i in cal if recs[i][0] in POSTHOC15]
    with open(out, "wb") as fh:
        pickle.dump({"preds": preds, "errmaps": errmaps, "models": models, "T": T, "summary": summary,
                     "test": rows(test), "regress": rows(regress), "posthoc": post}, fh)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

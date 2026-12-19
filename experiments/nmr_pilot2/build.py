"""2차 준비: 나누기(1차와 같은 방식, C2 제외 적용) → 예측기 → 오차 지도 → 문턱 T.

사용: python build.py <sd 파일> <출력.pkl> [--keep-program]
  --keep-program : 비교 분석. 출처 불분명 스펙트럼을 빼지 않는다 (1차와 같은 데이터 조건)
"""
import json
import pickle
import random
import sys
import numpy as np
from common2 import (read_records2, skeleton, fill_by_symmetry, eligible_mol, alternatives,
                     Predictor, distinct_peaks, predicted_peaks, dp_match)

SEED = 20261220
N_CAL, N_MAIN, N_EXT = 1000, 20, 300


def make_smap(errmap):
    def smap(p):
        _, r, _, cls = p
        return errmap.get((r, cls), errmap[(r, "*")])
    return smap


def main(path, out, keep_program):
    recs = list(read_records2(path))
    excluded = {r[0] for r in recs if r[4]["provenance"] == "program-tagged"} if not keep_program else set()
    print("레코드:", len(recs), "출처 불분명으로 제외:", len(excluded))
    by_skel = {}
    for i, rec in enumerate(recs):
        by_skel.setdefault(skeleton(rec[1]), []).append(i)
    skels = sorted(by_skel)
    random.Random(SEED).shuffle(skels)

    need = N_CAL + N_MAIN + N_EXT
    chosen = []
    for sk in skels:
        if len(chosen) >= need:
            break
        for i in by_skel[sk]:
            rid, key, mol, sh, method, obs = recs[i]
            if rid in excluded or not sh or not eligible_mol(mol):
                continue
            if fill_by_symmetry(mol, sh) is None:      # 고르기에만 씀 (판정에는 안 씀)
                continue
            if not alternatives(mol):
                continue
            chosen.append((sk, i))
            break
    cal, main_t, ext = chosen[:N_CAL], chosen[N_CAL:N_CAL + N_MAIN], chosen[N_CAL + N_MAIN:need]
    held = {c[0] for c in chosen}

    pred = Predictor()
    ntrain = 0
    for rid, key, mol, sh, method, obs in recs:
        if sh and rid not in excluded and skeleton(key) not in held:
            pred.add(mol, sh)
            ntrain += 1
    pred.freeze()
    print("보정/주/확장:", len(cal), len(main_t), len(ext), "학습:", ntrain)

    # 오차 지도: 배정이 알려진 정답 구조로 (1차와 같은 방식). 판정이 아니라 예측기 오차를 재는 일이다.
    res = {}
    for sk, i in cal:
        mol, sh = recs[i][2], recs[i][3]
        p = pred.predict(mol)
        for j, v in sh.items():
            val, r, n, cls = p[j]
            if r >= 2:
                res.setdefault((r, cls), []).append(abs(v - val))
                res.setdefault((r, "*"), []).append(abs(v - val))
    errmap = {(r, "*"): float(np.mean(res[(r, "*")])) for r in (2, 3, 4)}
    for k, v in res.items():
        if k[1] != "*" and len(v) >= 30:
            errmap[k] = float(np.mean(v))
    smap = make_smap(errmap)

    # 문턱 T: 서로 다른 피크 목록 + 겹침 허용 짝짓기의 M (4절 8단계)
    Ms, n_inelig, n_count = [], 0, 0
    for sk, i in cal:
        mol, sh = recs[i][2], recs[i][3]
        peaks, ok = predicted_peaks(mol, pred, smap)
        if not ok:
            n_inelig += 1
            continue
        obs = distinct_peaks(sh.values())
        if len(obs) > len(peaks):
            n_count += 1          # M을 정의할 수 없다. T 계산에서 빼고 센다.
            continue
        c, _ = dp_match(obs, peaks)
        Ms.append(c / len(peaks))
    T = float(np.percentile(Ms, 95))
    summary = {"records": len(recs), "excluded_program_tagged": len(excluded), "train": ntrain,
               "cal_eligible": len(Ms) + n_count, "cal_ineligible": n_inelig,
               "cal_peakcount_violation": n_count, "T": T, "M_cal_median": float(np.median(Ms)),
               "errmap": {f"r{k[0]}/{k[1]}": round(v, 3) for k, v in sorted(errmap.items(), key=str)}}
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    keep = lambda lst: [(sk,) + tuple(recs[i]) for sk, i in lst]
    with open(out, "wb") as fh:
        pickle.dump({"pred": pred, "errmap": errmap, "T": T, "summary": summary,
                     "main": keep(main_t), "ext": keep(ext)}, fh)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], "--keep-program" in sys.argv[3:])

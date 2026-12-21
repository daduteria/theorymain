"""사후 분석(PREREG_6C 판정을 바꾸지 않음): 배정값과 검출 피크 사이 상수 기준 차를 ±5 ppm에서 훑어 대응 수가 최대인 이동을 찾는다.
사용: python posthoc6c_offset.py <요약 json> <출력 json> <5차 bmrb 목록 폴더> <내려받기 폴더>"""
import json
import sys

import numpy as np

sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from run6c_real import match  # noqa: E402

S = json.load(open(sys.argv[1]))
S2 = {}
lst_typ = json.load(open(sys.argv[3] + "/all_Atom_chem_shift.Atom_type.json"))
lst_val = json.load(open(sys.argv[3] + "/all_Atom_chem_shift.Val.json"))
from run6c_real import assigned_c, process_entry  # noqa: E402
for e in S["eval"]:
    eid = e["id"]
    asg = assigned_c({"typ": lst_typ, "val": lst_val}, eid)
    o, acq, procs = process_entry(sys.argv[4] + f"/{eid}/13C")
    det = sorted(p["ppm"] for p in o["peaks"])
    best = (len(match(asg, det, 0.1)), 0.0)
    for sft in np.arange(-5, 5.0001, 0.01):
        n = len(match([a + sft for a in asg], det, 0.1))
        if n > best[0] or (n == best[0] and abs(sft) < abs(best[1])):
            best = (n, float(sft))
    m = match([a + best[1] for a in asg], det, 0.1)
    S2[eid] = {"n_assigned": len(asg), "n_matched_at_0": e["n_matched"], "best_shift_ppm": round(best[1], 3), "n_matched_at_best": best[0],
               "residual_median_at_best": float(np.median([abs(d) for _, _, d in m])) if m else None, "solvent": e["acq"]["SOLVENT"]}
    print(eid, S2[eid], flush=True)
json.dump(S2, open(sys.argv[2], "w"), ensure_ascii=False, indent=1)


# 2단계(사후): 이동 + 척도. det ≈ a + b·asg 를 대응 쌍으로 맞추고 반복(3회) 재대응
def affine(asg, det, s0):
    a, b = s0, 1.0
    for _ in range(3):
        m = match([a + b * x for x in asg], det, 0.1)
        if len(m) < 3:
            break
        X = np.array([asg[i] for i, _, _ in m]); Y = np.array([det[j] for _, j, _ in m])
        b, a = np.polyfit(X, Y, 1)
    m = match([a + b * x for x in asg], det, 0.1)
    return float(a), float(b), len(m), float(np.median([abs(d) for _, _, d in m])) if m else None


for e in S["eval"]:
    eid = e["id"]
    asg = assigned_c({"typ": lst_typ, "val": lst_val}, eid)
    o, acq, procs = process_entry(sys.argv[4] + f"/{eid}/13C")
    det = sorted(p["ppm"] for p in o["peaks"])
    a, b, n, r = affine(asg, det, S2[eid]["best_shift_ppm"])
    S2[eid]["affine"] = {"intercept": a, "slope": b, "slope_minus_1_ppm_per_100ppm": (b - 1) * 100, "n_matched": n, "residual_median": r,
                         "procs_SF": procs.get("SF") if procs else None, "acqus_SFO1": acq.get("SFO1"), "BF1": acq.get("BF1")}
    print(eid, S2[eid]["affine"], flush=True)
json.dump(S2, open(sys.argv[2], "w"), ensure_ascii=False, indent=1)

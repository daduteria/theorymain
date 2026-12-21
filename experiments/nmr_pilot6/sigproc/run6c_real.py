"""6차 Track 6C 실측 평가 (PREREG_6C 3절, PSC-11–13) + 개발 진단.
사용: python run6c_real.py <내려받기 폴더> <선정 기록 json> <5차 bmrb 목록 폴더> <5차 bmrb 엔트리 폴더> <요약 출력 json>
처리 기본값 LB 1 Hz, 0 채움 ×2, k = 6. 기준은 procs SF. 배정값·피크 목록은 기준 맞춤에 쓰지 않는다."""
import glob
import json
import os
import sys

import numpy as np
from scipy.optimize import linear_sum_assignment

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sigproc6 as P  # noqa: E402

MERGE, TOL = 0.02, 0.1


def assigned_c(lst, eid):
    typ = lst["typ"].get(eid, [])
    val = lst["val"].get(eid, [])
    v = sorted(float(x) for t, x in zip(typ, val) if t == "C")
    out = []
    for x in v:                       # 0.02 ppm 안의 같은 값은 하나로
        if out and x - out[-1][-1] <= MERGE:
            out[-1].append(x)
        else:
            out.append([x])
    return [float(np.mean(g)) for g in out]


def match(a, b, tol):
    if not a or not b:
        return []
    C = np.abs(np.subtract.outer(np.asarray(a), np.asarray(b)))
    big = np.where(C > tol, 1e9, C)
    r, c = linear_sum_assignment(big)
    return [(int(i), int(j), float(b[j] - a[i])) for i, j in zip(r, c) if C[i, j] <= tol]


def read_1r(folder):
    """TopSpin 처리 스펙트럼. ppm_i = OFFSET − i·SW_p/(SF·SI). 세기 × 2^NC_proc"""
    pr = P.read_jcamp(folder + "/pdata/1/procs")
    dt = (">" if pr.get("BYTORDP") == "1" else "<") + ("f8" if pr.get("DTYPP") == "2" else "i4")
    y = np.fromfile(folder + "/pdata/1/1r", dtype=dt).astype(float) * 2.0 ** float(pr.get("NC_proc", 0))
    si, sf, off, swp = int(pr["SI"]), float(pr["SF"]), float(pr["OFFSET"]), float(pr["SW_p"])
    ppm = off - np.arange(si) * swp / (sf * si)
    return ppm[: len(y)], y[:si], pr


def detect_1r(ppm, y, sf, k=6.0):
    """sigproc6와 같은 검출기(SPS-7–10)를 TopSpin 스펙트럼에 적용. 축을 오름차순 Hz로 바꿔 넣는다."""
    f = ppm[::-1] * sf
    r = y[::-1]
    r, b, mask = P.baseline(r)
    sig = P.noise_sigma(r, mask)
    idx, prop = P.detect(r, sig, k)
    pk = P.fit_peaks(f, r, idx, prop, sig)
    return [x[0] / sf for x in pk], abs(f[1] - f[0])


def process_entry(folder):
    raw, acq = P.read_fid(folder)
    z = P.to_complex(raw)
    procs = P.read_jcamp(folder + "/pdata/1/procs") if os.path.exists(folder + "/pdata/1/procs") else None
    out = P.process(z, acq, procs)
    return out, acq, procs


def evaluate(eid, folder, lst):
    out, acq, procs = process_entry(folder)
    det = sorted(p["ppm"] for p in out["peaks"])
    asg = assigned_c(lst, eid)
    m = match(asg, det, TOL)
    rel = []
    for x in range(len(m)):
        for y in range(x + 1, len(m)):
            (i1, j1, _), (i2, j2, _) = m[x], m[y]
            rel.append(abs((det[j1] - det[j2]) - (asg[i1] - asg[i2])))
    e = {"id": eid, "n_assigned_distinct": len(asg), "n_detected": len(det), "n_matched": len(m),
         "abs_dppm": [d for _, _, d in m], "median_abs_dppm": float(np.median([abs(d) for _, _, d in m])) if m else None,
         "median_signed_dppm": float(np.median([d for _, _, d in m])) if m else None,
         "rel_spacing_err_median": float(np.median(rel)) if rel else None,
         "unmatched_assigned": [asg[i] for i in range(len(asg)) if i not in {a for a, _, _ in m}],
         "phase": out["phase"], "group_delay": out["group_delay"], "reference": out["reference"],
         "point_spacing_hz": out["point_spacing_hz"], "sigma": out["sigma"],
         "acq": {k: acq.get(k) for k in ("PULPROG", "SOLVENT", "SFO1", "SW_h", "TD", "DSPFVS", "DECIM", "GRPDLY", "NS")}}
    if os.path.exists(folder + "/pdata/1/1r"):
        ppm, y, pr = read_1r(folder)
        sf = float(pr["SF"])
        d1r, sp1r = detect_1r(ppm, y, sf)
        mm = match(sorted(d1r), det, TOL)
        ps_ppm = out["point_spacing_hz"] / sf
        e["topspin"] = {"n_peaks_1r": len(d1r), "n_matched": len(mm), "median_abs_dppm": float(np.median([abs(d) for _, _, d in mm])) if mm else None,
                        "median_abs_points": float(np.median([abs(d) for _, _, d in mm]) / ps_ppm) if mm else None,
                        "topspin_phase": [pr.get("PHC0"), pr.get("PHC1")], "lb_topspin": pr.get("LB"), "si": pr.get("SI"),
                        "assigned_recall_1r": len(match(asg, sorted(d1r), TOL)) / len(asg) if asg else None}
    return e


def old_layout_13c(entry_dir):
    """5차 엔트리 폴더(set01/<번호>)에서 1D ¹³C 실험을 고른다: NUC1 13C, 펄스 프로그램 이름으로 DEPT/1D 구분"""
    res = []
    for acq in sorted(glob.glob(entry_dir + "/set01/*/acqus")):
        p = P.read_jcamp(acq)
        if "13C" in p.get("NUC1", "") and os.path.exists(os.path.dirname(acq) + "/fid"):
            res.append((os.path.dirname(acq), p.get("PULPROG", ""), p.get("SOLVENT", "")))
    return res


if __name__ == "__main__":
    root, selrec, lstdir, olddir, outf = sys.argv[1:6]
    sel = json.load(open(selrec))
    lst = {"typ": json.load(open(os.path.join(lstdir, "all_Atom_chem_shift.Atom_type.json"))),
           "val": json.load(open(os.path.join(lstdir, "all_Atom_chem_shift.Val.json")))}
    S = {"eval": [], "dev": {}, "selection": {"population": sel["population"], "n_tried": len(sel["tried"]),
                                              "selected": sel["selected"], "skipped": [t for t in sel["tried"] if t["id"] not in sel["selected"]]}}
    for eid in sel["selected"]:
        try:
            S["eval"].append(evaluate(eid, os.path.join(root, eid, "13C"), lst))
        except Exception as ex:      # 실패도 기록한다
            S["eval"].append({"id": eid, "error": repr(ex)})
        print(eid, {k: S["eval"][-1].get(k) for k in ("n_assigned_distinct", "n_matched", "median_abs_dppm", "error")}, flush=True)
    ok = [e for e in S["eval"] if "error" not in e]
    na = sum(e["n_assigned_distinct"] for e in ok)
    nm = sum(e["n_matched"] for e in ok)
    allabs = [abs(d) for e in ok for d in e["abs_dppm"]]
    rel = [e["rel_spacing_err_median"] for e in ok if e["rel_spacing_err_median"] is not None]
    ts = [e["topspin"]["median_abs_points"] for e in ok if e.get("topspin") and e["topspin"]["median_abs_points"] is not None]
    S["PSC-11"] = {"recall": nm / na if na else None, "matched": nm, "assigned_distinct": na, "pass": na > 0 and nm / na >= 0.90}
    S["PSC-12"] = {"median_abs_dppm": float(np.median(allabs)) if allabs else None, "pass": bool(allabs) and float(np.median(allabs)) <= 0.05,
                   "relative_spacing_err_median_of_entries": float(np.median(rel)) if rel else None}
    if not S["PSC-12"]["pass"]:
        S["PSC-12"]["absolute_reference"] = "미확립"
    S["PSC-13"] = {"median_abs_points_of_entries": float(np.median(ts)) if ts else None, "n_entries": len(ts),
                   "pass": bool(ts) and float(np.median(ts)) <= 2}
    # 개발 진단
    for eid in ("bmse000028", "bmse000236"):
        f = os.path.join(root, eid, "13C")
        if os.path.exists(f + "/fid"):
            try:
                S["dev"][eid] = evaluate(eid, f, lst)
            except Exception as ex:
                S["dev"][eid] = {"error": repr(ex)}
    for eid in ("bmse000016", "bmse000028", "bmse000076", "bmse000236", "bmse000994"):
        exps = old_layout_13c(os.path.join(olddir, eid))
        S["dev"].setdefault(eid + "_old_layout", {})["experiments"] = [{"dir": os.path.basename(d), "pulprog": pp, "solvent": so} for d, pp, so in exps]
        for d, pp, so in exps:
            if "dept" in pp.lower():
                continue
            try:
                e = evaluate(eid, d, lst)
                S["dev"][eid + "_old_layout"][os.path.basename(d)] = e
            except Exception as ex:
                S["dev"][eid + "_old_layout"][os.path.basename(d)] = {"error": repr(ex)}
    json.dump(S, open(outf, "w"), ensure_ascii=False, indent=1, default=lambda o: o.item() if isinstance(o, np.generic) else str(o))
    print("PSC-11", S["PSC-11"], "\nPSC-12", S["PSC-12"], "\nPSC-13", S["PSC-13"])

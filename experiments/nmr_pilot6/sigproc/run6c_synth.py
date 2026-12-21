"""6차 Track 6C 합성 FID 격자 시험 (PREREG_6C 2절, PSC-01–07). 사용: python run6c_synth.py <작업 폴더(저장소 밖)> <요약 출력 폴더>
정답 대응은 Hungarian 일대일 배정, 허용 거리 max(0.5·관측 반치폭, 1 Hz). 한 검출 피크는 정답 하나에만 대응한다."""
import os
for _v in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_v] = "1"
import json
import sys
import time
from multiprocessing import Pool

import numpy as np
from scipy.optimize import linear_sum_assignment

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "nmr_pilot5", "external"))
import synth6 as G  # noqa: E402
import sigproc6 as P  # noqa: E402
import fid_probe  # noqa: E402

SEED = 20261221
LB, ZF, K = 1.0, 2, 6.0
WORK = sys.argv[1] if len(sys.argv) > 1 else "/tmp/c6"
OUT = sys.argv[2] if len(sys.argv) > 2 else "."


def match(true_hz, det_hz, tol):
    """반환 (대응 쌍 [(i_true, j_det, Δ)], 놓친 정답 색인, 거짓 검출 색인)"""
    if not len(true_hz) or not len(det_hz):
        return [], list(range(len(true_hz))), list(range(len(det_hz)))
    C = np.abs(np.subtract.outer(np.asarray(true_hz), np.asarray(det_hz)))
    big = C.copy()
    big[C > tol] = 1e9
    r, c = linear_sum_assignment(big)
    pairs = [(int(i), int(j), float(det_hz[j] - true_hz[i])) for i, j in zip(r, c) if C[i, j] <= tol]
    mi = {i for i, _, _ in pairs}
    mj = {j for _, j, _ in pairs}
    return pairs, [i for i in range(len(true_hz)) if i not in mi], [j for j in range(len(det_hz)) if j not in mj]


def wrap(a):
    return (a + 180) % 360 - 180


def spectrum_job(spec):
    """spec: dict(group, cell, rep, peaks [(ppm, amp, t2)], extra [(ppm, amp, t2, 이름)], gd, p0, p1, snr, td, rho, fp, sf_bias, dss)"""
    rng = np.random.default_rng([SEED, spec["uid"]])
    t2_ref = spec["peaks"][0][2]
    td = spec.get("td", G.TD)
    n = td // 2
    a_ref = max(a for _, a, _ in spec["peaks"])
    sigma = G.nominal_sigma(spec["snr"], a_ref, t2_ref, LB, n)
    allp = [(G.ppm_to_hz(x), a, t2) for x, a, t2 in spec["peaks"]] + [(G.ppm_to_hz(x), a, t2) for x, a, t2, _ in spec.get("extra", [])]
    z = G.make_fid(allp, td=td, gd=spec["gd"], p0=spec["p0"], p1=spec["p1"], sigma=sigma, rho=spec.get("rho", 0.0),
                   first_point=spec.get("fp", 1.0), rng=rng)
    sf_rec = G.SF_TRUE * (1 + spec.get("sf_bias", 0.0) * 1e-6)
    p = {"SW_h": G.SW, "SFO1": G.SFO1, "BF1": G.SF_TRUE}
    iref = ("DSS", 0.0) if spec.get("dss") else None
    res = {"uid": spec["uid"], "group": spec["group"], "cell": spec["cell"], "rep": spec["rep"]}
    true_hz = [G.ppm_to_hz(x) for x, _, _ in spec["peaks"]]
    extra_hz = [G.ppm_to_hz(x) for x, _, _, _ in spec.get("extra", [])]
    fw = [G.fwhm_obs(t2, LB) for _, _, t2 in spec["peaks"]]
    tol = max(0.5 * max(fw), 1.0)
    runs = [("auto", None)]
    if spec.get("oracle"):
        runs.append(("oracle_phase", (spec["p0"], spec["p1"])))
    for tag, ph in runs:
        t0 = time.time()
        out = P.process(z, p, {"SF": sf_rec}, lb=LB, zf=ZF, k=K, phase=ph, gd=spec["gd"], internal_ref=iref)
        secs = time.time() - t0
        det = out["peaks"]
        # 알려진 추가 신호(DSS, 넓은 혹)에 대응하는 검출은 거짓 피크에서 뺀다(따로 센다)
        ex_det = set()
        for k_, eh in enumerate(extra_hz):
            ew = max(0.5 * G.fwhm_obs(spec["extra"][k_][2], LB), 1.0)
            for j, d in enumerate(det):
                if abs(d["hz"] - eh) <= ew:
                    ex_det.add(j)
        keep = [j for j in range(len(det)) if j not in ex_det]
        dh = [det[j]["hz"] for j in keep]
        pairs, miss, false = match(true_hz, dh, tol)
        rows = []
        for i, j, d in pairs:
            q = det[keep[j]]
            x, a, t2 = spec["peaks"][i]
            Ht = a * G.height_per_amp(t2, LB)
            Wt = G.fwhm_obs(t2, LB)
            rows.append({"i": i, "dhz": d, "dfwhm": d / Wt, "fwhm_rel": q["fwhm_hz"] / Wt - 1,
                         "area_rel": q["area"] / (np.pi * Ht * Wt / 2) - 1, "snr_meas": q["snr"],
                         "dppm_true": q["ppm"] - x})
        # 남은 위상 오차(정답 위치에서)
        ph_err = [float(wrap((out["phase"][0] + out["phase"][1] * f / G.SW) - (spec["p0"] + spec["p1"] * f / G.SW))) for f in true_hz]
        res[tag] = {"n_true": len(true_hz), "matched": rows, "missed": miss, "n_false": len(false), "n_extra_det": len(ex_det),
                    "phase": out["phase"], "phase_err_at_peaks": ph_err, "reference": out["reference"],
                    "reference_bias_ppm": out["reference_bias_ppm"], "seconds": secs, "tol_hz": tol}
    # fid_probe 비교: Bruker 폴더로 써서 5차 코드 그대로 판독
    if spec.get("fidprobe"):
        fold = os.path.join(WORK, f"fp_{spec['uid']}")
        G.write_bruker(fold, z, grpdly=spec["gd"], sf_rec=sf_rec)
        _, ppm, mag, gd_used = fid_probe.spectrum(fold)
        pk, noise = fid_probe.peaks(ppm, mag)
        true_ppm = [x for x, _, _ in spec["peaks"]]
        det_ppm = [x for x, _ in pk]
        extra_ppm = [x for x, _, _, _ in spec.get("extra", [])]
        det_ppm = [x for x in det_ppm if all(abs(x - e) > tol / G.SF_TRUE for e in extra_ppm)]
        pr, mi, fa = match(true_ppm, det_ppm, tol / G.SF_TRUE)
        res["fid_probe"] = {"n_true": len(true_ppm), "n_matched": len(pr), "n_false": len(fa), "gd_used": gd_used,
                            "dhz": [d * G.SF_TRUE for _, _, d in pr],
                            "dfwhm": [d * G.SF_TRUE / G.fwhm_obs(spec["peaks"][i][2], LB) for i, _, d in pr]}
        # 같은 폴더를 sigproc6 판독 경로(read_fid·to_complex)로도 읽어 메모리 경로와 같은지 본다
        raw, acq = P.read_fid(fold)
        zz = P.to_complex(raw)
        res["read_path_maxdiff"] = float(np.max(np.abs(zz - z)))
    return res


def build_specs():
    rng = np.random.default_rng(SEED)
    specs = []
    uid = 0

    def add(**kw):
        nonlocal uid
        kw["uid"] = uid
        specs.append(kw)
        uid += 1

    def five_positions():
        while True:
            x = np.sort(rng.uniform(5, 205, 5))
            if np.all(np.diff(x) >= 5):
                return [float(v) for v in x]

    # G1 고립
    for snr in (5, 10, 20, 50, 200, 2000):
        for t2 in (0.1, 0.3, 1.0):
            for gd in (0.0, 67.98):
                for rep in range(5):
                    xs = five_positions()
                    add(group="G1", cell={"snr": snr, "t2": t2, "gd": gd}, rep=rep, peaks=[(x, 1.0, t2) for x in xs], gd=gd,
                        p0=float(rng.uniform(-180, 180)), p1=float(rng.uniform(-60, 60)), snr=snr, oracle=True,
                        fidprobe=snr in (50, 200, 2000))
    # G2 쌍 분리
    t2 = 0.3
    W = G.fwhm_obs(t2, LB)
    for sep in (0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0):
        for rep in range(10):
            c = float(rng.uniform(40, 170))
            d_ppm = sep * W / G.SF_TRUE
            add(group="G2", cell={"sep_fwhm": sep}, rep=rep, peaks=[(c, 1.0, t2), (c + d_ppm, 1.0, t2)], gd=0.0,
                p0=float(rng.uniform(-180, 180)), p1=float(rng.uniform(-60, 60)), snr=100, oracle=True)
    # G3 동적 범위
    for ratio in (0.01, 0.05):
        for rep in range(5):
            c = float(rng.uniform(40, 170))
            add(group="G3", cell={"ratio": ratio}, rep=rep, peaks=[(c, 1.0, 0.3), (c + 3.0, ratio, 0.3)], gd=0.0,
                p0=float(rng.uniform(-180, 180)), p1=float(rng.uniform(-60, 60)), snr=2000, oracle=True)
    # G4 기준선 (첫 점 ×1.5 / 넓은 혹: T2* 2 ms, 진폭 5배)
    for kind in ("first_point", "hump"):
        for rep in range(5):
            xs = five_positions()
            kw = dict(group="G4", cell={"kind": kind}, rep=rep, peaks=[(x, 1.0, 0.3) for x in xs], gd=0.0,
                      p0=float(rng.uniform(-180, 180)), p1=float(rng.uniform(-60, 60)), snr=100, oracle=True)
            if kind == "first_point":
                kw["fp"] = 1.5
            else:
                kw["extra"] = [(float(rng.uniform(30, 180)), 5.0, 0.002, "hump")]
            add(**kw)
    # G5 기준 편향
    for bias in (-0.5, 0.5):
        for dss in (True, False):
            for rep in range(5):
                xs = [x for x in five_positions()]
                kw = dict(group="G5", cell={"sf_bias_ppm": bias, "dss": dss}, rep=rep, peaks=[(x, 1.0, 0.3) for x in xs], gd=0.0,
                          p0=float(rng.uniform(-180, 180)), p1=float(rng.uniform(-60, 60)), snr=200, sf_bias=bias, dss=dss)
                if dss:
                    kw["extra"] = [(0.0, 1.0, 0.3, "DSS")]
                add(**kw)
    # G6 잘림
    for rep in range(5):
        add(group="G6", cell={"td": 4096}, rep=rep, peaks=[(x, 1.0, 1.0) for x in five_positions()], gd=0.0,
            p0=float(rng.uniform(-180, 180)), p1=float(rng.uniform(-60, 60)), snr=200, td=4096, oracle=True)
    # G7 색잡음
    for rep in range(5):
        add(group="G7", cell={"rho": 0.5}, rep=rep, peaks=[(x, 1.0, 0.3) for x in five_positions()], gd=0.0,
            p0=float(rng.uniform(-180, 180)), p1=float(rng.uniform(-60, 60)), snr=50, rho=0.5, oracle=True)
    return specs


def q(v, p):
    return float(np.percentile(v, p)) if len(v) else None


def summarize(R, tag="auto"):
    out = {}
    # G1 칸별
    g1 = {}
    for r in R:
        if r["group"] != "G1":
            continue
        key = f"snr{r['cell']['snr']}|t2{r['cell']['t2']}|gd{r['cell']['gd']}"
        g1.setdefault(key, []).append(r[tag])
    cells = {}
    for key, L in sorted(g1.items()):
        m = [x for s in L for x in s["matched"]]
        nt = sum(s["n_true"] for s in L)
        cells[key] = {"n_spectra": len(L), "recall": len(m) / nt, "false_per_spectrum": sum(s["n_false"] for s in L) / len(L),
                      "pos_abs_fwhm_p95": q([abs(x["dfwhm"]) for x in m], 95), "pos_abs_hz_median": q([abs(x["dhz"]) for x in m], 50),
                      "area_rel_abs_median": q([abs(x["area_rel"]) for x in m], 50), "fwhm_rel_abs_median": q([abs(x["fwhm_rel"]) for x in m], 50),
                      "snr_meas_median": q([x["snr_meas"] for x in m], 50),
                      "phase_err_abs_p95_deg": q([abs(e) for s in L for e in s["phase_err_at_peaks"]], 95)}
    out["G1_cells"] = cells

    def pool_g1(cond):
        L = [r[tag] for r in R if r["group"] == "G1" and cond(r["cell"])]
        m = [x for s in L for x in s["matched"]]
        nt = sum(s["n_true"] for s in L)
        return L, m, nt

    L, m, nt = pool_g1(lambda c: c["snr"] >= 20)
    psc01 = q([abs(x["dfwhm"]) for x in m], 95)
    L10, m10, nt10 = pool_g1(lambda c: c["snr"] >= 10)
    Lall, _, _ = pool_g1(lambda c: True)
    rec10 = len(m10) / nt10
    fps = sum(s["n_false"] for s in Lall) / len(Lall)
    fps_max_cell = max(v["false_per_spectrum"] for v in cells.values())
    L50, m50, _ = pool_g1(lambda c: c["snr"] >= 50)
    area = q([abs(x["area_rel"]) for x in m50], 50)
    fwr = q([abs(x["fwhm_rel"]) for x in m50], 50)
    out["PSC-01"] = {"pos_abs_fwhm_p95_snr_ge20": psc01, "threshold": 0.10, "pass": psc01 is not None and psc01 <= 0.10}
    out["PSC-02"] = {"recall_snr_ge10": rec10, "false_per_spectrum_all": fps, "false_per_spectrum_worst_cell": fps_max_cell,
                     "recall_snr5": cells and np.mean([v["recall"] for k, v in cells.items() if k.startswith("snr5|")]),
                     "pass": rec10 >= 0.99 and fps_max_cell <= 0.05}
    out["PSC-04"] = {"area_rel_abs_median_snr_ge50": area, "fwhm_rel_abs_median_snr_ge50": fwr, "pass": area <= 0.05 and fwr <= 0.10}
    for gd in (0.0, 67.98):
        Lg, mg, ntg = pool_g1(lambda c, gd=gd: c["gd"] == gd and c["snr"] >= 20)
        Lg10, mg10, ntg10 = pool_g1(lambda c, gd=gd: c["gd"] == gd and c["snr"] >= 10)
        out.setdefault("by_gd", {})[str(gd)] = {"pos_p95_fwhm_snr_ge20": q([abs(x["dfwhm"]) for x in mg], 95), "recall_snr_ge10": len(mg10) / ntg10,
                                               "false_per_spectrum": np.mean([s["n_false"] for s in Lg10])}
    g = out["by_gd"]["67.98"]
    out["PSC-06"] = {"gd_67.98": g, "pass": g["pos_p95_fwhm_snr_ge20"] <= 0.10 and g["recall_snr_ge10"] >= 0.99 and
                     max(v["false_per_spectrum"] for k, v in cells.items() if "gd67.98" in k) <= 0.05}
    out["PSC-05"] = {"note": "자동 위상(무작위 p0·p1)에서 PSC-01·02 성립 여부 = PSC-01·02 판정과 같다", "pass": out["PSC-01"]["pass"] and out["PSC-02"]["pass"],
                     "phase_err_abs_deg_p50": q([abs(e) for s in Lall for e in s["phase_err_at_peaks"]], 50),
                     "phase_err_abs_deg_p95": q([abs(e) for s in Lall for e in s["phase_err_at_peaks"]], 95)} if tag == "auto" else None
    # G2
    g2 = {}
    for r in R:
        if r["group"] == "G2":
            g2.setdefault(r["cell"]["sep_fwhm"], []).append(r[tag])
    out["G2"] = {str(k): {"both_detected": np.mean([len(s["matched"]) == 2 for s in L]),
                          "n_det_mean": np.mean([len(s["matched"]) + s["n_false"] for s in L]),
                          "n_false_mean": np.mean([s["n_false"] for s in L])} for k, L in sorted(g2.items())}
    ok_wide = all(out["G2"][str(k)]["both_detected"] >= 0.95 for k in (1.5, 2.0, 3.0) if str(k) in out["G2"])
    ok_narrow = all(out["G2"][str(k)]["both_detected"] == 0 for k in (0.25, 0.5) if str(k) in out["G2"])
    out["PSC-03"] = {"wide_ge_1.5_both_ge_0.95": ok_wide, "narrow_le_0.5_never_two": ok_narrow, "pass": ok_wide and ok_narrow}
    # 보고 전용 묶음
    for gname in ("G3", "G4", "G6", "G7"):
        d = {}
        for r in R:
            if r["group"] == gname and tag in r:
                d.setdefault(json.dumps(r["cell"]), []).append(r[tag])
        out[gname] = {}
        for k, L in d.items():
            m = [x for s in L for x in s["matched"]]
            e = {"recall": len(m) / sum(s["n_true"] for s in L), "false_per_spectrum": np.mean([s["n_false"] for s in L]),
                 "pos_abs_fwhm_p95": q([abs(x["dfwhm"]) for x in m], 95), "extra_signal_detections_mean": np.mean([s["n_extra_det"] for s in L])}
            if gname == "G3":
                e["small_peak_recall"] = np.mean([any(x["i"] == 1 for x in s["matched"]) for s in L])
            out[gname][k] = e
    return out


def summarize_g5(R):
    d = {}
    for r in R:
        if r["group"] == "G5":
            d.setdefault(json.dumps(r["cell"]), []).append(r["auto"])
    out = {}
    ok = True
    for k, L in d.items():
        c = json.loads(k)
        err = [x["dppm_true"] for s in L for x in s["matched"]]
        e = {"median_ppm_error": float(np.median(err)), "max_abs_ppm_error": float(np.max(np.abs(err))),
             "labels": sorted({s["reference"] for s in L}), "bias_found": [s["reference_bias_ppm"] for s in L]}
        if c["dss"]:
            e["ok"] = abs(e["median_ppm_error"]) <= 0.005 and all(s["reference"].startswith("내부 기준") for s in L)
        else:
            e["ok"] = all("독립 검증 안 됨" in s["reference"] for s in L)
        ok &= e["ok"]
        out[k] = e
    return {"cells": out, "PSC-07": {"pass": ok}}


def summarize_fp(R):
    out = {}
    for snr in (50, 200, 2000):
        L = [r for r in R if r["group"] == "G1" and r["cell"]["snr"] == snr and "fid_probe" in r]
        fp = [r["fid_probe"] for r in L]
        sp = [r["auto"] for r in L]
        out[str(snr)] = {
            "fid_probe": {"recall": sum(x["n_matched"] for x in fp) / sum(x["n_true"] for x in fp),
                          "false_per_spectrum": np.mean([x["n_false"] for x in fp]),
                          "pos_abs_fwhm_p95": q([abs(v) for x in fp for v in x["dfwhm"]], 95)},
            "sigproc6": {"recall": sum(len(x["matched"]) for x in sp) / sum(x["n_true"] for x in sp),
                         "false_per_spectrum": np.mean([x["n_false"] for x in sp]),
                         "pos_abs_fwhm_p95": q([abs(m["dfwhm"]) for x in sp for m in x["matched"]], 95)}}
    out["read_path_maxdiff"] = max(r.get("read_path_maxdiff", 0.0) for r in R)
    return out


if __name__ == "__main__":
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    specs = build_specs()
    if os.environ.get("QUICK"):
        specs = specs[::25]
    t0 = time.time()
    with Pool(4) as pool:
        R = pool.map(spectrum_job, specs, chunksize=1)
    secs = time.time() - t0
    json.dump(R, open(os.path.join(WORK, "c6_synth_raw.json"), "w"))
    S = {"n_spectra": len(R), "wall_seconds": secs, "cpu_seconds_processing": float(sum(r["auto"]["seconds"] for r in R)),
         "settings": {"SW": G.SW, "TD": G.TD, "SFO1": G.SFO1, "LB": LB, "ZF": ZF, "k_sigma": K, "seed": SEED},
         "auto_phase": summarize(R, "auto"), "oracle_phase_diagnostic": summarize(R, "oracle_phase") if not os.environ.get("QUICK") else None,
         "G5": summarize_g5(R), "fid_probe_comparison": summarize_fp(R)}
    json.dump(S, open(os.path.join(OUT, "c6_synthetic_summary.json"), "w"), ensure_ascii=False, indent=1,
              default=lambda o: o.item() if isinstance(o, np.generic) else str(o))
    print("done", len(R), round(secs, 1))
    for k in ("PSC-01", "PSC-02", "PSC-03", "PSC-04", "PSC-05", "PSC-06"):
        print(k, S["auto_phase"][k])
    print("PSC-07", S["G5"]["PSC-07"])

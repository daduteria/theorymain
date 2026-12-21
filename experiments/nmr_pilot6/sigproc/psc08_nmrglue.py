"""PSC-08 둘째 부분: BMRB 개발 스펙트럼에서 sigproc6 처리와 nmrglue 처리(remove_digital_filter + 같은 LB·0 채움·위상)를 비교한다.
검출·맞춤(SPS-7–10)은 같은 함수를 쓴다. 그래서 차이는 SPS-1–5(판독, 복소, 그룹 지연, FT, 위상 적용) 차이다.
사용: python psc08_nmrglue.py <출력 json> <스펙트럼 폴더>...   (nmrglue가 있는 환경)"""
import json
import os
import sys

import nmrglue as ng
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sigproc6 as P  # noqa: E402

LB, ZF, K = 1.0, 2, 6.0


def ng_process(folder, phase, own_phase=False):
    dic, data = ng.bruker.read(folder)
    sw = float(dic["acqus"]["SW_h"])
    data = ng.bruker.remove_digital_filter(dic, data)
    n = data.shape[-1]
    data = ng.proc_base.em(data, lb=LB / sw)
    data = ng.proc_base.zf_size(data, ZF * n)
    s = ng.proc_base.fft(data)
    N = len(s)
    # sigproc6 위상 p0 + p1·(i − N/2)/N  =  (p0 − p1/2) + p1·i/N  (nmrglue ps 정의)
    if own_phase:                       # 사후 변형: nmrglue 스펙트럼에 따로 자동 위상
        q0, q1 = P.autophase(s)
        s = P.apply_phase(s, q0, q1)
        phase_used = [float(q0), float(q1)]
    else:
        p0, p1 = phase
        s = ng.proc_base.ps(s, p0=p0 - p1 / 2, p1=p1)
        phase_used = list(phase)
    r = s.real
    r, b, mask = P.baseline(r)
    sig = P.noise_sigma(r, mask)
    idx, prop = P.detect(r, sig, K)
    f = P.axis_hz(N, sw)
    pk = P.fit_peaks(f, r, idx, prop, sig)
    return [x[0] for x in pk], sw / N, n, phase_used


if __name__ == "__main__":
    out = {}
    for folder in sys.argv[2:]:
        raw, acq = P.read_fid(folder)
        z = P.to_complex(raw)
        procs = P.read_jcamp(folder + "/pdata/1/procs") if os.path.exists(folder + "/pdata/1/procs") else None
        o = P.process(z, acq, procs, lb=LB, zf=ZF, k=K)
        mine = [p["hz"] for p in o["peaks"]]
        theirs, ps, n_ng, _ = ng_process(folder, o["phase"])
        d = []
        for x in mine:
            if theirs:
                j = int(np.argmin(np.abs(np.array(theirs) - x)))
                d.append(float((theirs[j] - x) / ps))
        th2, ps2, _, ph2 = ng_process(folder, None, own_phase=True)
        d2 = [float((th2[int(np.argmin(np.abs(np.array(th2) - x)))] - x) / ps2) for x in mine] if th2 else []
        key = "/".join(folder.rstrip("/").split("/")[-3:])
        out[key] = {"n_sigproc6": len(mine), "n_nmrglue": len(theirs), "nearest_diff_points": d,
                    "max_abs_points": max(abs(v) for v in d) if d else None, "group_delay": o["group_delay"],
                    "n_complex_sigproc6": len(z), "n_complex_nmrglue_after_filter_removal": n_ng,
                    "pass_within_1_point": bool(d) and max(abs(v) for v in d) <= 1.0 and len(mine) == len(theirs),
                    "posthoc_own_autophase": {"phase_sigproc6": o["phase"], "phase_nmrglue_auto": ph2, "n_nmrglue": len(th2),
                                              "nearest_diff_points": d2, "max_abs_points": max(abs(v) for v in d2) if d2 else None}}
        print(key, out[key]["n_sigproc6"], out[key]["n_nmrglue"], out[key]["max_abs_points"], o["group_delay"], flush=True)
    out["PSC-08_processing_pass"] = all(v["pass_within_1_point"] for k, v in out.items() if isinstance(v, dict))
    out["note"] = "판정은 사전등록 정의(같은 위상)로만 한다. posthoc_own_autophase는 원인 분석용 사후 변형이다."
    json.dump(out, open(sys.argv[1], "w"), ensure_ascii=False, indent=1)

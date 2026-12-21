"""감사 보조 시험(읽기 전용): 알려진 주파수로 만든 합성 FID를 external/fid_probe.py의 spectrum()·peaks()에 넣어
피크 위치를 되찾는지 본다. fid_probe.py는 고치지 않고 import만 한다. 합성 자료는 인자로 받은 폴더(저장소 밖)에 쓴다.
사용: python synthetic_fid_check.py <작업 폴더> <출력.json>"""
import json, os, sys
import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, "..", "nmr_pilot5", "external"))
from fid_probe import spectrum, peaks  # noqa: E402

work, out = sys.argv[1], sys.argv[2]
SW, TD, SFO1, O1 = 22123.89, 65536, 100.6127290, 10061.27   # L-Ala 13C acqus와 같은 규모, O1 ≈ 100 ppm
BF1 = SFO1 - O1 * 1e-6
CASES = {
    "isolated": [(18.85, 1.0, 0.5), (53.20, 0.8, 0.5), (178.56, 0.12, 2.0)],      # (ppm, 진폭, T2* s)
    "close_pair_0.05ppm": [(65.48, 0.5, 0.5), (65.53, 0.5, 0.5)],                  # 약 5 Hz 간격
    "close_pair_0.40ppm": [(77.95, 0.5, 0.5), (78.35, 0.5, 0.5)],
}
rng = np.random.default_rng(20261221)
res = {"params": {"SW_h": SW, "TD": TD, "SFO1": SFO1, "O1": O1, "LB_Hz": 2.0, "noise_sd_rel": 0.002}, "cases": {}}
for name, lines in CASES.items():
    d = os.path.join(work, name); os.makedirs(d, exist_ok=True)
    n = TD // 2; t = np.arange(n) / SW
    fid = np.zeros(n, complex)
    for ppm, a, t2 in lines:
        f = ppm * BF1 - O1
        fid += a * np.exp(2j * np.pi * f * t) * np.exp(-t / t2)
    fid += rng.normal(0, 0.002, n) + 1j * rng.normal(0, 0.002, n)
    raw = np.empty(TD); raw[0::2] = fid.real; raw[1::2] = fid.imag
    (raw * 2e8).astype("<i4").tofile(os.path.join(d, "fid"))
    open(os.path.join(d, "acqus"), "w").write(
        f"##$PULPROG= <synthetic>\n##$SOLVENT= <none>\n##$NS= 1\n##$TD= {TD}\n##$SW_h= {SW}\n##$SFO1= {SFO1}\n"
        f"##$O1= {O1}\n##$DECIM= 1\n##$DSPFVS= 0\n##$GRPDLY= 0\n##$BYTORDA= 0\n##$DTYPA= 0\n##$D= (0..63)\n0 2.0\n")
    p, ppm_ax, spec, gd = spectrum(d)
    pk, noise = peaks(ppm_ax, spec)
    det = sorted(round(a, 4) for a, _ in pk)
    err = []
    for ppm, _, _ in lines:
        near = min(det, key=lambda x: abs(x - ppm)) if det else None
        err.append({"true_ppm": ppm, "nearest_detected": near, "abs_err_ppm": None if near is None else round(abs(near - ppm), 4)})
    res["cases"][name] = {"n_true": len(lines), "n_detected": len(det), "detected": det, "errors": err,
                          "digital_resolution_ppm_after_zf2": round(SW / (2 * n) / BF1, 5)}
json.dump(res, open(out, "w"), ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False))

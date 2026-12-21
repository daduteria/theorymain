"""6차 Track 6C 합성 FID 생성기 (PREREG_6C 2절). 정답 매개변수를 알고 있는 Bruker 형식 FID를 만든다.

모형 (복소 직교 검출, 점 n = 0..TD/2−1, Δt = 1/SW):
  z_n = Σ_k a_k · exp(i·(2π f_k (n − gd) Δt − φ_k)) · exp(−(n − gd) Δt / T2*_k) + ε_n
  - gd: 디지털 필터 그룹 지연(점, 소수 허용). 실제 필터의 과도 응답 대신 해석적 연장을 쓴다(n < gd에서 약간 커짐).
  - φ_k = p0 + p1 · (f_k / SW): 처리 쪽 apply_phase가 +p0 + p1·x로 되돌리는 위상.
  - ε_n: 실·허 각각 독립 정규(σ_t) 또는 1차 자기회귀(ρ). σ_t는 명목 SNR에서 정한다(아래 nominal_sigma).
명목 SNR = 처리 뒤 흡수 모드 피크 높이 / 실수부 잡음 σ. 높이 H = a·(1/(1−e^{−ΔtR}) − 1/2), R = 1/T2* + π·LB.
잡음 σ_spec = σ_t · sqrt(Σ w_n²), w_0 = 1/2, w_n = e^{−π·LB·n·Δt}. 관측 반치폭 = R/π = 1/(πT2*) + LB [Hz].
"""
import os

import numpy as np

SW, TD, SFO1 = 22123.89, 65536, 100.6127
CARRIER_PPM = 100.0
SF_TRUE = SFO1 / (1 + CARRIER_PPM * 1e-6)       # 반송파가 100 ppm에 오도록 정한 참 기준 주파수 (MHz)


def ppm_to_hz(ppm, sf=SF_TRUE):
    """δ → 반송파 기준 주파수 f [Hz]. δ = (SFO1·10⁶ + f − SF·10⁶)/SF 의 역"""
    return sf * (1 + ppm * 1e-6) * 1e6 - SFO1 * 1e6


def fwhm_obs(t2, lb):
    return 1 / (np.pi * t2) + lb


def height_per_amp(t2, lb, sw=SW):
    R = 1 / t2 + np.pi * lb
    return 1 / (1 - np.exp(-R / sw)) - 0.5


def nominal_sigma(snr, a, t2, lb, n, sw=SW):
    w = np.exp(-np.pi * lb * np.arange(n) / sw)
    w[0] = 0.5
    return a * height_per_amp(t2, lb, sw) / snr / np.sqrt(np.sum(w ** 2))


def make_fid(peaks, td=TD, sw=SW, gd=0.0, p0=0.0, p1=0.0, sigma=0.0, rho=0.0, first_point=1.0, rng=None):
    """peaks: [(f Hz, 진폭 a, T2* s)]. 반환 복소 FID(길이 td/2)."""
    n = td // 2
    t = (np.arange(n) - gd) / sw
    z = np.zeros(n, complex)
    for f, a, t2 in peaks:
        ph = np.deg2rad(p0 + p1 * (f / sw))
        z += a * np.exp(1j * (2 * np.pi * f * t - ph)) * np.exp(-t / t2)
    if sigma > 0:
        rng = rng or np.random.default_rng()
        e = rng.normal(0, 1, (2, n))
        if rho:
            u = e.copy()
            c = np.sqrt(1 - rho ** 2)
            for i in range(1, n):
                e[:, i] = rho * e[:, i - 1] + c * u[:, i]
        z += sigma * (e[0] + 1j * e[1])
    z[0] *= first_point
    return z


def write_bruker(folder, z, td=None, sw=SW, sfo1=SFO1, bf1=SF_TRUE, grpdly=0.0, sf_rec=None):
    """float64 리틀 엔디언 FID + 최소 acqus (+ pdata/1/procs SF). fid_probe·sigproc6 판독 경로 시험용."""
    os.makedirs(folder + "/pdata/1", exist_ok=True)
    raw = np.empty(2 * len(z))
    raw[0::2], raw[1::2] = z.real, z.imag
    raw.astype("<f8").tofile(folder + "/fid")
    td = td or len(raw)
    o1 = (sfo1 - bf1) * 1e6
    with open(folder + "/acqus", "w") as fh:
        fh.write("##TITLE= synthetic NMP6\n")
        for k, v in (("PULPROG", "<synth>"), ("SOLVENT", "<synth>"), ("NS", 1), ("TD", td), ("SW_h", sw), ("SFO1", sfo1),
                     ("BF1", bf1), ("O1", o1), ("DECIM", 1), ("DSPFVS", 0), ("GRPDLY", grpdly), ("BYTORDA", 0), ("DTYPA", 2)):
            fh.write(f"##${k}= {v}\n")
        fh.write("##$D= (0..63)\n0 1\n##END=\n")
    with open(folder + "/pdata/1/procs", "w") as fh:
        fh.write(f"##$SF= {sf_rec if sf_rec else bf1}\n##END=\n")

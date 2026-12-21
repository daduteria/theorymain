"""6차 Track 6C 신호 처리 모듈 (판정 밖, 검증용). 단계를 함수 하나씩으로 나눈다.
각 단계의 식·단위·정보 손실은 SIGNAL_PROCESSING_VALIDATION.md 2절에 있다(SPS-1–10).
5차 external/fid_probe.py는 고치지 않는다(비교 대상으로만 둔다)."""
import re

import numpy as np
from scipy.optimize import minimize, least_squares
from scipy.signal import find_peaks

# Bruker DSP 그룹 지연 표 (DSPFVS 10–12). 값은 감사 6C에서 nmrglue 표와 대조한다(PSC-08).
GD_TABLE = {
    10: {2: 44.75, 3: 33.5, 4: 66.625, 6: 59.083333333333333, 8: 68.5625, 12: 60.375, 16: 69.53125, 24: 61.020833333333333,
         32: 70.015625, 48: 61.34375, 64: 70.2578125, 96: 61.505208333333333, 128: 70.37890625, 192: 61.5859375,
         256: 70.439453125, 384: 61.626302083333333, 512: 70.4697265625, 768: 61.646484375, 1024: 70.48486328125,
         1536: 61.656575520833333, 2048: 70.492431640625},
    11: {2: 46.0, 3: 36.5, 4: 48.0, 6: 50.166666666666667, 8: 53.25, 12: 69.5, 16: 72.25, 24: 70.166666666666667, 32: 72.75,
         48: 70.5, 64: 73.0, 96: 70.666666666666667, 128: 72.5, 192: 71.333333333333333, 256: 72.25, 384: 71.666666666666667,
         512: 72.125, 768: 71.833333333333333, 1024: 72.0625, 1536: 71.916666666666667, 2048: 72.03125},
    12: {2: 46.0, 3: 36.5, 4: 48.0, 6: 50.166666666666667, 8: 53.25, 12: 69.5, 16: 71.625, 24: 70.166666666666667, 32: 72.125,
         48: 70.5, 64: 72.375, 96: 70.666666666666667, 128: 72.5, 192: 71.333333333333333, 256: 72.25, 384: 71.666666666666667,
         512: 72.125, 768: 71.833333333333333, 1024: 72.0625, 1536: 71.916666666666667, 2048: 72.03125},
}


# ---------- SPS-1 원시 판독 ----------
def read_jcamp(path):
    t = open(path, errors="replace").read()
    out = {}
    for m in re.finditer(r"##\$?([A-Za-z0-9_]+)=\s*(.*)", t):
        out[m.group(1)] = m.group(2).strip()
    return out


def read_fid(folder):
    """반환 (원시 1D 배열 float, acqus dict). BYTORDA 0 = 리틀, 1 = 빅. DTYPA 0 = int32, 2 = float64"""
    p = read_jcamp(folder + "/acqus")
    endian = ">" if p.get("BYTORDA") == "1" else "<"
    dt = endian + ("f8" if p.get("DTYPA") == "2" else "i4")
    raw = np.fromfile(folder + "/fid", dtype=dt).astype(float)
    td = int(p["TD"])
    return raw[:td], p


# ---------- SPS-2 복소 신호 ----------
def to_complex(raw):
    """직교 검출 실·허 교대 저장 → 복소. 이 저장 규약에서 켤레를 취하지 않으면 주파수 축이 맞는다(합성 시험으로 확인)."""
    n = len(raw) // 2
    return raw[0:2 * n:2] + 1j * raw[1:2 * n:2]


# ---------- SPS-3 디지털 필터 그룹 지연 ----------
def group_delay(p):
    g = float(p.get("GRPDLY", "-1") or -1)
    if g > 0:
        return g, "GRPDLY"
    dspfvs, decim = int(float(p.get("DSPFVS", 0))), int(float(p.get("DECIM", 1)))
    if dspfvs in GD_TABLE and decim in GD_TABLE[dspfvs]:
        return GD_TABLE[dspfvs][decim], "table"
    return 0.0, "none"


def remove_group_delay_spectrum(spec, gd):
    """주파수 영역에서 시간 이동 gd 점(소수 포함)을 되돌린다: S'(k) = S(k)·exp(+2πi·gd·k/N), k는 fftshift 전 색인.
    정수 roll + 1차 위상과 같은 효과. 필터 과도 응답 점은 스펙트럼 위상 기울기로 흡수된다."""
    N = len(spec)
    k = np.fft.fftfreq(N) * N
    return spec * np.exp(2j * np.pi * gd * k / N)


# ---------- SPS-4 푸리에 변환 ----------
def fft_spectrum(z, zf=2, lb=0.0, sw=None):
    """지수 아포다이제이션(lb Hz) → 0 채움(zf배) → FFT. 반환 fftshift 전 복소 스펙트럼.
    0 채움은 점 간격만 줄인다. 물리 분해능(선폭)은 바꾸지 않는다."""
    n = len(z)
    if lb and sw:
        z = z * np.exp(-np.pi * lb * np.arange(n) / sw)
    zz = np.zeros(zf * n, complex)
    zz[:n] = z
    zz[0] *= 0.5                      # 첫 점 절반(기준선 오프셋 방지, 표준 관행)
    return np.fft.fft(zz)


def axis_hz(N, sw):
    """fftshift 뒤 주파수 축 (반송파 기준 Hz). 첫 점 −sw/2"""
    return -sw / 2 + np.arange(N) * sw / N


# ---------- SPS-5 위상 보정 ----------
def apply_phase(s, p0, p1):
    """s: fftshift 뒤. p0, p1 도. 1차 위상은 축 중앙 기준 선형"""
    N = len(s)
    x = (np.arange(N) - N / 2) / N
    return s * np.exp(1j * np.deg2rad(p0 + p1 * x))


def autophase(s, p1_range=180.0):
    """엔트로피 최소화(Chen et al. 2002 꼴) + 음수 벌점. 여러 출발점에서 Nelder–Mead."""
    sm = s[:: max(1, len(s) // 32768)]

    def cost(v):
        r = apply_phase(sm, v[0], v[1]).real
        d = np.abs(np.diff(r))
        h = d / (d.sum() + 1e-300)
        ent = -np.sum(h * np.log(h + 1e-300))
        neg = r[r < 0]
        return ent + 1e3 * np.sum(neg ** 2) / (np.sum(r ** 2) + 1e-300)

    best = None
    for p0 in range(-180, 180, 30):
        for p1 in (0.0, -p1_range / 2, p1_range / 2):
            res = minimize(cost, [p0, p1], method="Nelder-Mead", options={"xatol": 0.05, "fatol": 1e-9, "maxiter": 400})
            if best is None or res.fun < best.fun:
                best = res
    p0, p1 = best.x
    r = apply_phase(s, p0, p1)
    if r.real.sum() < 0:          # 전체가 뒤집힌 해
        p0 += 180
    return ((p0 + 180) % 360) - 180, p1


# ---------- SPS-6 기준 주파수 ----------
def ppm_axis(N, p, procs=None):
    """기준 정보로 ppm 축을 만든다. 우선순위: procs SF(장비가 기록한 기준 주파수) → 없음.
    δ = (SFO1·10⁶ + f − SF·10⁶)/SF [ppm]. 기록 피크 목록은 쓰지 않는다(NCR-02).
    반환 (ppm 축, 기준 출처)."""
    sw, sfo1 = float(p["SW_h"]), float(p["SFO1"])
    f = axis_hz(N, sw)
    if procs and procs.get("SF"):
        sf = float(procs["SF"])
        return (sfo1 * 1e6 + f - sf * 1e6) / sf, "장비 SF(procs, 독립 검증 안 됨)"
    bf1 = float(p.get("BF1", sfo1))
    return (sfo1 * 1e6 + f - bf1 * 1e6) / bf1, "BF1(기준 미보정)"


def hz_to_ppm(f, sfo1, sf):
    return (sfo1 * 1e6 + f - sf * 1e6) / sf


def reference_internal(peaks_hz, sfo1, sf_rec, ref_ppm=0.0, window=1.0):
    """내부 기준 물질(DSS/TMS, 정의상 ref_ppm)이 시료에 있다고 메타데이터에 적힌 경우에만 쓴다.
    장비 SF 축에서 ref_ppm ± window 안의 가장 높은 피크를 기준 물질로 보고 SF를 다시 정한다:
    SF' = (SFO1·10⁶ + f_ref)/(10⁶·(1 + ref_ppm·10⁻⁶)). 반환 (SF' 또는 None, 편향 ppm 또는 None).
    피크 목록(기록값)은 쓰지 않는다. 기준 물질 피크가 창 안에 없으면 None(장비 SF 유지)."""
    cand = [(h, f) for f, h in peaks_hz if abs(hz_to_ppm(f, sfo1, sf_rec) - ref_ppm) <= window]
    if not cand:
        return None, None
    h, f = max(cand)
    sf_new = (sfo1 * 1e6 + f) / (1e6 * (1 + ref_ppm * 1e-6))
    return sf_new, float(hz_to_ppm(f, sfo1, sf_rec) - ref_ppm)


# ---------- SPS-7 기준선 ----------
def baseline(r, order=3, k=3.0, iters=8):
    """잡음 점(|r − 기준선| < k·σ)에 다항식 반복 맞춤. 반환 (보정 스펙트럼, 기준선, 잡음 점 마스크)"""
    x = np.linspace(-1, 1, len(r))
    mask = np.ones(len(r), bool)
    for _ in range(iters):
        c = np.polynomial.polynomial.polyfit(x[mask], r[mask], order)
        b = np.polynomial.polynomial.polyval(x, c)
        res = r - b
        s = 1.4826 * np.median(np.abs(res[mask] - np.median(res[mask])))
        new = np.abs(res) < k * s
        if new.sum() < 0.2 * len(r) or np.array_equal(new, mask):
            break
        mask = new
    return r - b, b, mask


# ---------- SPS-8 잡음 ----------
def noise_sigma(r, mask):
    """흡수 모드 실수부의 잡음 점 표준편차(정규에 가까움). 크기 스펙트럼 MAD(fid_probe)와 다르다."""
    v = r[mask]
    return float(1.4826 * np.median(np.abs(v - np.median(v))))


# ---------- SPS-9 피크 검출 ----------
def detect(r, sigma, k=6.0, min_width_pts=2.0):
    """높이 > k·σ, 돋음(prominence) > k·σ, 반치폭 ≥ min_width_pts. 꼬리 위 잔물결은 돋음 조건에서 떨어진다."""
    idx, prop = find_peaks(r, height=k * sigma, prominence=k * sigma, width=min_width_pts)
    return idx, prop


# ---------- SPS-10 피크 매개변수 ----------
def lorentz(x, x0, h, w, c):
    return h * (w / 2) ** 2 / ((x - x0) ** 2 + (w / 2) ** 2) + c


def fit_peaks(f_hz, r, idx, prop, sigma):
    """각 피크 주변 창(±3 반치폭 추정)에 로렌츠 맞춤. 반환 [(위치 Hz, 높이, 반치폭 Hz, 면적, SNR, 맞춤 성공)]"""
    df = f_hz[1] - f_hz[0]
    out = []
    for j, i in enumerate(idx):
        wpts = max(prop["widths"][j], 2.0)
        lo, hi = int(max(0, i - 3 * wpts)), int(min(len(r), i + 3 * wpts + 1))
        x, y = f_hz[lo:hi], r[lo:hi]
        # 3점 포물선 초기값
        if 0 < i < len(r) - 1:
            a, b, c = r[i - 1], r[i], r[i + 1]
            den = a - 2 * b + c
            dx = 0.5 * (a - c) / den if den != 0 else 0.0
        else:
            dx = 0.0
        x0 = f_hz[i] + dx * df
        p0 = [x0, r[i], wpts * df, 0.0]
        try:
            sol = least_squares(lambda v: lorentz(x, *v) - y, p0,
                                bounds=([x0 - 2 * wpts * df, 0, df * 0.2, -np.inf], [x0 + 2 * wpts * df, np.inf, 20 * wpts * df, np.inf]))
            x0f, hf, wf, cf = sol.x
            ok = sol.success
        except Exception:
            x0f, hf, wf, ok = x0, r[i], wpts * df, False
        out.append((float(x0f), float(hf), float(abs(wf)), float(np.pi * hf * abs(wf) / 2), float(hf / sigma), bool(ok)))
    return out


# ---------- 전체 처리 ----------
def process(z, p, procs=None, lb=1.0, zf=2, k=6.0, phase=None, gd=None, internal_ref=None):
    """복소 FID → 피크 목록. 반환 dict(peaks, ppm 축, 위상, 기준 출처, 잡음, 정보 손실 기록)
    internal_ref: None 또는 (이름, 정의 ppm). 시료에 기준 물질이 있다는 메타데이터가 있을 때만 준다."""
    sw = float(p["SW_h"])
    if gd is None:
        gd, gd_src = group_delay(p)
    else:
        gd_src = "given"
    S = fft_spectrum(z, zf, lb, sw)
    S = remove_group_delay_spectrum(S, gd)
    s = np.fft.fftshift(S)
    if phase is None:
        p0, p1 = autophase(s)
    else:
        p0, p1 = phase
    r = apply_phase(s, p0, p1).real
    r, b, mask = baseline(r)
    sig = noise_sigma(r, mask)
    idx, prop = detect(r, sig, k)
    f = axis_hz(len(r), sw)
    ppm, ref_src = ppm_axis(len(r), p, procs)
    pk = fit_peaks(f, r, idx, prop, sig)
    sfo1 = float(p["SFO1"])
    sf = float(procs["SF"]) if procs and procs.get("SF") else float(p.get("BF1", sfo1))
    ref_bias = None
    if internal_ref is not None:
        sf_new, ref_bias = reference_internal([(x[0], x[1]) for x in pk], sfo1, sf, internal_ref[1])
        if sf_new is not None:
            sf, ref_src = sf_new, f"내부 기준({internal_ref[0]})"
    peaks = []
    for (x0, h, w, area, snr, ok) in pk:
        ppm0 = hz_to_ppm(x0, sfo1, sf)
        peaks.append({"ppm": float(ppm0), "hz": x0, "height": h, "fwhm_hz": w, "area": area, "snr": snr, "fit_ok": ok})
    return {"peaks": peaks, "phase": [float(p0), float(p1)], "group_delay": [gd, gd_src], "reference": ref_src, "reference_bias_ppm": ref_bias, "sf_used": sf,
            "sigma": sig, "point_spacing_hz": sw / len(r), "lb_hz": lb, "zf": zf,
            "info_lost": ["분산 성분(위상 보정 뒤 실수부만 사용)", "기준선 다항식에 흡수된 넓은 신호", f"검출 문턱 {k}σ 아래 신호",
                          "맞춤 창 밖 꼬리", "다중선 미세 구조(로렌츠 단일선 가정)"]}

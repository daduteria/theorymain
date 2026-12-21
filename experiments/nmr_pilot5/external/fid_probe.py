"""E2/E3 소규모 점검: Bruker 1D FID → 크기 스펙트럼 → 피크 목록. BMRB 피크 목록·배정값과 대조.
위상 보정 없이 크기 스펙트럼만 쓴다(해상도 일부 손실, 진단용). 사용: python fid_probe.py <acqus 폴더> <13C.list 또는 -> <배정값 ppm,콤마>"""
import re, sys, json
import numpy as np

# Bruker DSP 그룹 지연 (DSPFVS 10–13, nmrglue bruker.py 표와 같은 값)
GD = {10: {2: 44.75, 3: 33.5, 4: 66.625, 6: 59.083333333333333, 8: 68.5625, 12: 60.375, 16: 69.53125, 24: 61.020833333333333,
           32: 70.015625, 48: 61.34375, 64: 70.2578125, 96: 61.505208333333333, 128: 70.37890625},
      11: {2: 46.0, 3: 36.5, 4: 48.0, 6: 50.166666666666667, 8: 53.25, 12: 69.5, 16: 72.25, 24: 70.166666666666667, 32: 72.75,
           48: 70.5, 64: 73.0}, 12: {2: 46.311, 3: 36.530, 4: 47.870, 6: 50.229, 8: 53.289, 12: 69.551, 16: 71.600, 24: 70.184,
           32: 72.138, 48: 70.528, 64: 72.348}}


def acqus(path):
    t = open(path + "/acqus", errors="replace").read()
    g = lambda k: (re.search(r"##\$" + k + r"=\s*(.*)", t) or [None, None])[1]
    p = {k: g(k) for k in ("PULPROG", "SOLVENT", "NS", "TD", "SW_h", "SFO1", "O1", "DECIM", "DSPFVS", "GRPDLY", "BYTORDA", "DTYPA")}
    m = re.search(r"##\$D=\s*\(0\.\.\d+\)\s*\n([^\n#]*)", t)
    p["D1"] = float(m.group(1).split()[1]) if m else None
    return p


def spectrum(path, lb=2.0):
    p = acqus(path)
    dt = ">i4" if p["BYTORDA"] == "1" else "<i4"
    if p["DTYPA"] not in ("0", None):
        dt = dt.replace("i4", "f8")
    raw = np.fromfile(path + "/fid", dtype=dt).astype(float)
    td = int(p["TD"])
    fid = raw[:td:2] + 1j * raw[1:td:2]
    gd = float(p["GRPDLY"]) if p["GRPDLY"] and float(p["GRPDLY"]) > 0 else GD.get(int(p["DSPFVS"]), {}).get(int(float(p["DECIM"])), 0.0)
    fid = np.roll(fid, -int(round(gd)))
    sw = float(p["SW_h"]); n = len(fid); t = np.arange(n) / sw
    fid = fid * np.exp(-np.pi * lb * t)
    spec = np.abs(np.fft.fftshift(np.fft.fft(fid, 2 * n)))
    f = np.linspace(-sw / 2, sw / 2, 2 * n, endpoint=False)
    sfo1, o1 = float(p["SFO1"]), float(p["O1"])
    bf1 = sfo1 - o1 * 1e-6
    ppm = (o1 + f) / bf1
    return p, ppm, spec, gd


def peaks(ppm, spec, k=8.0):
    noise = 1.4826 * np.median(np.abs(spec - np.median(spec)))
    base = np.median(spec)
    out = []
    for i in range(2, len(spec) - 2):
        if spec[i] > spec[i - 1] and spec[i] >= spec[i + 1] and spec[i] - base > k * noise:
            out.append((float(ppm[i]), float((spec[i] - base) / noise)))
    # 같은 피크의 곁가지(크기 스펙트럼 잔물결) 제거: ±0.3 ppm 안 최대만 남긴다
    keep = [a for a in out if all(not (abs(a[0] - b[0]) < 0.3 and b[1] > a[1]) for b in out)]
    return keep, float(noise)


if __name__ == "__main__":
    path, lst, asg = sys.argv[1], sys.argv[2], [float(x) for x in sys.argv[3].split(",")] if len(sys.argv) > 3 and sys.argv[3] else []
    p, ppm, spec, gd = spectrum(path)
    pk, noise = peaks(ppm, spec)
    listed = []
    if lst != "-":
        for line in open(lst, errors="replace"):
            m = re.match(r"\s*\d+\s+[\d.]+\s+[-\d.]+\s+([-\d.]+)\s+([-\d.]+)", line)
            if m:
                listed.append((float(m.group(1)), float(m.group(2))))
    # 기준 맞춤: 목록 최대 피크에 가장 가까운 검출 피크로 오프셋 추정
    refs = [x[0] for x in listed] or asg
    off, best = 0.0, -1
    for o in np.arange(-6, 6, 0.01):          # 기준(SR) 미지: 참조값과 가장 많이 맞는 평행 이동
        sc = sum(1 for v in refs if any(abs(a + o - v) < 0.15 for a, _ in pk))
        if sc > best:
            best, off = sc, float(o)
    res = [v - (a + off) for v in refs for a, _ in pk if abs(a + off - v) < 0.15]
    if res:
        off += float(np.median(res))            # 잔차 중앙값으로 미세 조정
    pk = [(round(a + off, 3), round(s, 1)) for a, s in pk if 0 < a + off < 230]
    match = []
    for v in sorted(set(asg) | {x[0] for x in listed}):
        c = min(pk, key=lambda x: abs(x[0] - v)) if pk else None
        match.append({"ref_ppm": v, "detected_ppm": c[0] if c and abs(c[0] - v) < 0.5 else None, "snr": c[1] if c and abs(c[0] - v) < 0.5 else None})
    print(json.dumps({"pulprog": p["PULPROG"], "solvent_param": p["SOLVENT"], "NS": p["NS"], "D1_s": p["D1"], "group_delay": gd,
                      "ref_offset_ppm": round(off, 3), "n_detected_peaks_snr>8": len(pk), "detected": pk[:20], "listed": listed,
                      "match": match}, ensure_ascii=False))

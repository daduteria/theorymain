"""2차 사전 실험 공용 함수. 1차 common.py를 그대로 가져오고 새 부분만 더한다.

새 부분: 방법·관측 기록(C1), 출처 표시(C2), 서로 다른 피크 목록(C3), 피크 수·겹침 판정(C4).
사전등록: PREREG.md
"""
import math
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "nmr_pilot"))
from common import (Chem, skeleton, fill_by_symmetry, eligible_mol, alternatives,  # noqa: E402,F401
                    Predictor, canon, CONTROLS)

ROUND = 0.1          # 실측 피크 반올림 (ppm)
WINDOW = 0.1         # 우연 겹침으로 볼 거리 (ppm)
ALPHA = 0.01         # 우연 겹침 확률 하한


# ---------- 읽기 (1차 read_records + 측정 조건 칸) ----------
def _indexed(v):
    """'0:125 1:Unreported' → {'0': '125', '1': 'Unreported'}"""
    if v is None:
        return {}
    return {k: s.strip() for k, s in re.findall(r"(\d+):(.*?)(?=\s\d+:|\s*$)", str(v).strip())}


def _known(x):
    return x if x and x not in ("Unreported", "Unknown") else "unknown"


def read_records2(path):
    sup = Chem.SDMolSupplier(path, removeHs=False, sanitize=True)
    for m in sup:
        if m is None:
            continue
        props = m.GetPropsAsDict()
        rid = str(props.get("nmrshiftdb2 ID", "")).strip()
        key = str(props.get("INChI key", "")).strip()
        spec = props.get("Spectrum 13C 0")
        mapping, k = {}, 0
        for a in m.GetAtoms():
            if a.GetAtomicNum() != 1:
                mapping[a.GetIdx()] = k
                k += 1
        try:
            mh = Chem.RemoveHs(m)
        except Exception:
            continue
        if mh.GetNumAtoms() != k:
            continue
        shifts, mult = {}, False
        if spec:
            acc = {}
            for part in str(spec).split("|"):
                part = part.strip()
                if not part:
                    continue
                f = part.split(";")
                if len(f) < 3:
                    continue
                try:
                    val, idx = float(f[0]), int(f[2])
                except ValueError:
                    continue
                if re.search(r"[QTDS]$", f[1]):
                    mult = True
                if idx not in mapping:
                    continue
                j = mapping[idx]
                if mh.GetAtomWithIdx(j).GetAtomicNum() != 6:
                    continue
                acc.setdefault(j, []).append(val)
            shifts = {j: sum(v) / len(v) for j, v in acc.items()}
        prog = _indexed(props.get("Program")).get("0")
        method = {
            "technique": "NMR", "acquisition": "unknown", "acquisition_verified": False,
            "nucleus": "13C", "dimensionality": 1,
            "field_MHz": _known(_indexed(props.get("Field Strength [MHz]")).get("0")),
            "temperature_K": _known(_indexed(props.get("Temperature [K]")).get("0")),
            "solvent": _known(_indexed(props.get("Solvent")).get("0")),
            "sample_state": "unknown", "decoupling": "unknown",
            "multiplicity_reported": mult,
            "provenance": "program-tagged" if prog else "measured-unverified",
            "program": prog or None,
        }
        observation = {"property": "chemical_shift", "unit": "ppm", "representation": "distinct_peak_list",
                       "assignment_used": False, "rounding_ppm": ROUND, "source": f"nmrshiftdb2:{rid}"}
        yield rid, key, mh, shifts, method, observation


# ---------- 표현 (C3) ----------
def distinct_peaks(values):
    """배정 번호를 버리고 0.1 ppm 반올림 후 같은 값을 합친 정렬 목록"""
    return sorted({round(v / ROUND) * ROUND for v in values})


def predicted_peaks(mol, pred, smap):
    """후보 자신의 대칭 등급마다 피크 하나: [(값, r_min, s, 탄소수)] 정렬, 그리고 자격"""
    p = pred.predict(mol)
    ranks = list(Chem.CanonicalRankAtoms(mol, breakTies=False))
    groups = {}
    for i, t in p.items():
        groups.setdefault(ranks[i], []).append(t)
    peaks = []
    for ts in groups.values():
        val = sum(t[0] for t in ts) / len(ts)
        r = min(t[1] for t in ts)
        rep = min(ts, key=lambda t: t[1])
        s = smap((val, r, rep[2], rep[3])) if r >= 2 else float("nan")
        peaks.append((val, r, s, len(ts)))
    eligible = all(t[1] >= 2 for t in p.values())
    return sorted(peaks), eligible


# ---------- 판정 (C4) ----------
def dp_match(obs, peaks):
    """정렬된 예측 피크를 정렬된 실측 피크에 순서 보존·전사로 짝짓는다. (비용, [실측 번호])"""
    n, m = len(peaks), len(obs)
    INF = float("inf")
    cost = [[abs(obs[j] - peaks[i][0]) / peaks[i][2] for j in range(m)] for i in range(n)]
    D = [[INF] * m for _ in range(n)]
    B = [[0] * m for _ in range(n)]
    D[0][0] = cost[0][0]
    for i in range(1, n):
        for j in range(m):
            same = D[i - 1][j]                       # 같은 실측 피크에 겹침
            nxt = D[i - 1][j - 1] if j > 0 else INF  # 다음 실측 피크로
            if same <= nxt:
                D[i][j], B[i][j] = same + cost[i][j], 0
            else:
                D[i][j], B[i][j] = nxt + cost[i][j], 1
    path, j = [m - 1], m - 1
    for i in range(n - 1, 0, -1):
        j = j - B[i][j]
        path.append(j)
    return D[n - 1][m - 1], path[::-1]


def _phi(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def coincidence_prob(peaks, path):
    """같은 실측 피크에 짝지어진 이웃 예측 피크들이 실제로 WINDOW 안에서 겹칠 확률의 곱"""
    P, merges = 1.0, 0
    for i in range(1, len(peaks)):
        if path[i] == path[i - 1]:
            merges += 1
            d = peaks[i][0] - peaks[i - 1][0]
            s1 = peaks[i][2] * math.sqrt(math.pi / 2)
            s2 = peaks[i - 1][2] * math.sqrt(math.pi / 2)
            sp = math.sqrt(s1 * s1 + s2 * s2)
            P *= _phi((WINDOW - d) / sp) - _phi((-WINDOW - d) / sp)
    return P, merges


def consistency(obs, peaks, T):
    """후보 하나의 일치 판정. 반환: dict(일치 여부, 이유, M, n_obs, n_pred, P, merges)"""
    n_obs, n_pred = len(obs), len(peaks)
    out = {"n_obs": n_obs, "n_pred": n_pred, "M": None, "P": None, "merges": None}
    if n_obs > n_pred:
        out.update(consistent=False, reason="실측 피크가 후보의 서로 다른 탄소보다 많음")
        return out
    c, path = dp_match(obs, peaks)
    M = c / n_pred
    P, merges = coincidence_prob(peaks, path)
    out.update(M=M, P=P, merges=merges)
    if M > T:
        out.update(consistent=False, reason="이동값 차이가 문턱보다 큼")
    elif P < ALPHA:
        out.update(consistent=False, reason=f"우연 겹침 {merges}개가 필요하나 확률이 낮음")
    else:
        out.update(consistent=True, reason="")
    return out

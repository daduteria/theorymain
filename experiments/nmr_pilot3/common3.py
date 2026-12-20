"""3차 공용 함수: 부분입체 위치를 나눈 예측 피크, 경험 겹침 모델, 규칙 R1/R2/R3 (사전등록 2.2절)."""
import bisect
import os
import sys

_here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(_here, "..", "nmr_pilot2"))
from common2 import (Chem, read_records2, skeleton, fill_by_symmetry, eligible_mol, alternatives,  # noqa: E402,F401
                     Predictor, canon, CONTROLS, distinct_peaks, dp_match, consistency, ROUND, ALPHA)
from common import env_ids, MAX_R  # noqa: E402

D_EDGES = [0.1, 0.25, 0.5, 1.0, 2.0, 4.0]     # |d| 구간 경계
MIN_CELL = 20


def d_bin(d):
    return bisect.bisect_right(D_EDGES, abs(d))


def k_bin(k):
    return max(k, 0)                              # {≤0, 1, 2, 3, 4}


def shared_level(ids, a, b):
    k = -1
    for r in range(MAX_R + 1):
        if ids[r][a] == ids[r][b]:
            k = r
    return k


def make_peaks(mol, pred, smap, min_r, split_dia):
    """[(값, r, s, 대표 원자, 부분입체 쌍 번호 또는 None)] 정렬, 자격.
    split_dia=True면 부분입체 위치 쌍을 같은 값의 두 피크로 나눈다 (R3)."""
    p = pred.predict(mol)
    ranks = list(Chem.CanonicalRankAtoms(mol, breakTies=False))
    groups = {}
    for i in p:
        groups.setdefault(ranks[i], []).append(i)
    has_stereo = bool(Chem.FindMolChiralCenters(mol, includeUnassigned=True, useLegacyImplementation=False)) if split_dia else False
    peaks = []
    for g, atoms in groups.items():
        ts = [p[i] for i in atoms]
        val = sum(t[0] for t in ts) / len(ts)
        rep = min(atoms, key=lambda i: p[i][1])
        r = p[rep][1]
        s = smap((val, r, p[rep][2], p[rep][3])) if r >= min_r else float("nan")
        dia = False
        if has_stereo and len(atoms) == 2:
            n0 = {n.GetIdx() for n in mol.GetAtomWithIdx(atoms[0]).GetNeighbors()}
            n1 = {n.GetIdx() for n in mol.GetAtomWithIdx(atoms[1]).GetNeighbors()}
            dia = bool(n0 & n1)
        if dia:
            peaks.append((val, r, s, atoms[0], g))
            peaks.append((val, r, s, atoms[1], g))
        else:
            peaks.append((val, r, s, rep, None))
    eligible = all(t[1] >= min_r for t in p.values())
    return sorted(peaks, key=lambda t: (t[0], t[3])), eligible


def as_c2(peaks):
    """common2 함수가 쓰는 꼴 (값, r, s, n)"""
    return [(t[0], t[1], t[2], 1) for t in peaks]


class OverlapModel:
    """이웃 예측 피크가 같은 실측 피크(0.1 ppm 반올림)로 겹칠 경험 확률. 보정 묶음 정답 구조로 맞춘다."""

    def __init__(self):
        self.cnt = {}

    def add(self, mol, peaks, shifts):
        ids = env_ids(mol)
        for a, b in zip(peaks, peaks[1:]):
            if a[4] is not None and a[4] == b[4]:
                continue                              # 부분입체 쌍은 따로 다룬다
            if a[3] not in shifts or b[3] not in shifts:
                continue
            ev = round(shifts[a[3]] / ROUND) == round(shifts[b[3]] / ROUND)
            for key in ((d_bin(b[0] - a[0]), k_bin(shared_level(ids, a[3], b[3]))), (d_bin(b[0] - a[0]), "*")):
                n, e = self.cnt.get(key, (0, 0))
                self.cnt[key] = (n + 1, e + int(ev))

    def prob(self, d, k):
        n, e = self.cnt.get((d_bin(d), k_bin(k)), (0, 0))
        if n < MIN_CELL:
            n, e = self.cnt.get((d_bin(d), "*"), (0, 0))
        return (e + 0.5) / (n + 1)

    def table(self):
        return {f"{k[0]}|{k[1]}": v for k, v in sorted(self.cnt.items(), key=str)}


def consistency_R1(obs, peaks, T):
    n_obs, n_pred = len(obs), len(peaks)
    out = {"n_obs": n_obs, "n_pred": n_pred, "M": None, "P": None, "merges": None}
    if n_obs > n_pred:
        out.update(consistent=False, reason="M 정의 불가 (실측 피크가 더 많음)")
        return out
    c, _ = dp_match(obs, as_c2(peaks))
    out["M"] = c / n_pred
    out.update(consistent=out["M"] <= T, reason="" if out["M"] <= T else "이동값 차이가 문턱보다 큼")
    return out


def consistency_R2(obs, peaks, T):
    return consistency(obs, as_c2(peaks), T)


def consistency_R3(obs, peaks, T, mol, model):
    n_obs, n_pred = len(obs), len(peaks)
    out = {"n_obs": n_obs, "n_pred": n_pred, "M": None, "P": None, "merges": None}
    if n_obs > n_pred:
        out.update(consistent=False, reason="실측 피크가 후보의 서로 다른 탄소(부분입체 위치 포함)보다 많음")
        return out
    c, path = dp_match(obs, as_c2(peaks))
    M = c / n_pred
    ids = env_ids(mol)
    P, merges = 1.0, 0
    for i in range(1, n_pred):
        if path[i] == path[i - 1]:
            a, b = peaks[i - 1], peaks[i]
            if a[4] is not None and a[4] == b[4]:
                continue
            merges += 1
            P *= model.prob(b[0] - a[0], shared_level(ids, a[3], b[3]))
    out.update(M=M, P=P, merges=merges)
    if M > T:
        out.update(consistent=False, reason="이동값 차이가 문턱보다 큼")
    elif P < ALPHA:
        out.update(consistent=False, reason=f"우연 겹침 {merges}개가 필요하나 경험 확률이 낮음")
    else:
        out.update(consistent=True, reason="")
    return out


class Hybrid:
    """P2: r_used ≥ 2는 P1 값, r_used = 1은 v2 값 (r_used = 0은 자격 밖이므로 값은 v2를 그대로 둔다)"""

    def __init__(self, p2):
        self.p2 = p2

    def predict(self, mol):
        sc = self.p2.scope.predict(mol)
        v2 = self.p2.predict(mol)
        return {i: (sc[i] if sc[i][1] >= 2 else v2[i]) for i in sc}

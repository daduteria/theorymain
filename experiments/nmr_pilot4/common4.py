"""4차 공용 함수: 표지 치환 시험으로 넓힌 부분입체 위치(R4-dia), 오차 크기를 넣은 겹침 모델(R4-ovl)."""
import bisect
import math
import os
import sys

_here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(_here, "..", "nmr_pilot3"))
from common3 import (Chem, read_records2, skeleton, fill_by_symmetry, eligible_mol, alternatives,  # noqa: E402,F401
                     canon, CONTROLS, distinct_peaks, dp_match, as_c2, ROUND, ALPHA, env_ids, MAX_R,
                     shared_level, k_bin, d_bin, MIN_CELL, OverlapModel, Hybrid, make_peaks,
                     consistency_R3)

Z_EDGES = [0.05, 0.1, 0.25, 0.5, 1.0, 2.0]


def z_bin(z):
    return bisect.bisect_right(Z_EDGES, z)


def k3(k):
    """환경 공유 수준을 세 단계로: ≤0, 1–2, ≥3 (칸 표본 부족을 막는다)"""
    return 0 if k <= 0 else (1 if k <= 2 else 2)


def _stereo_sites(m):
    out = set()
    for si in Chem.FindPotentialStereo(m, cleanIt=True, flagPossible=True):
        kind = "bond" if si.type == Chem.StereoType.Bond_Double else "atom"
        out.add((kind, si.centeredOn))
    return out


def _is_amide_N_pair(mol, a, b):
    """둘 다 같은 N에 붙고, 그 N이 H 없이 C(=O 또는 =S)에 붙어 있다 (회전 장벽, 동역학 가정)"""
    na = {n.GetIdx() for n in mol.GetAtomWithIdx(a).GetNeighbors() if n.GetAtomicNum() == 7}
    nb = {n.GetIdx() for n in mol.GetAtomWithIdx(b).GetNeighbors() if n.GetAtomicNum() == 7}
    for ni in na & nb:
        N = mol.GetAtomWithIdx(ni)
        if N.GetTotalNumHs() or N.GetIsAromatic():
            continue
        for c in N.GetNeighbors():
            if c.GetIdx() in (a, b) or c.GetAtomicNum() != 6:
                continue
            for bd in c.GetBonds():
                o = bd.GetOtherAtom(c)
                if bd.GetBondType() == Chem.BondType.DOUBLE and o.GetAtomicNum() in (8, 16):
                    return True
    return False


def heterotopic(mol, a, b):
    """같은 위상 등급의 두 탄소가 다른 피크로 갈릴 수 있는가. 이유 문자열 또는 None.
    표지 시험: a에 동위원소 표지를 붙였을 때 새 잠재 입체 요소가 생기고,
    그것이 이중 결합이거나 표지 분자에 잠재 입체 요소가 2개 이상이면 부분입체 위치로 본다.
    (거울상 위치는 새 요소 하나만 생기므로 걸리지 않는다.) 아마이드 N-알킬은 따로 본다."""
    if _is_amide_N_pair(mol, a, b):
        return "amide-rotation"
    base = _stereo_sites(mol)
    m = Chem.RWMol(mol)
    m.GetAtomWithIdx(a).SetIsotope(13)
    after = _stereo_sites(m)
    new = after - base
    if not new:
        return None
    if any(k == "bond" for k, _ in new):
        return "label-double-bond"
    if len(after) >= 2:
        return "label-multi-stereo"
    return None


def make_peaks4(mol, pred, smap, min_r):
    """[(값, r, s, 대표 원자, 갈림 묶음 번호 또는 None)] 정렬, 자격, 갈림 이유 목록"""
    p = pred.predict(mol)
    ranks = list(Chem.CanonicalRankAtoms(mol, breakTies=False))
    groups = {}
    for i in p:
        groups.setdefault(ranks[i], []).append(i)
    peaks, why = [], []
    for g, atoms in groups.items():
        ts = [p[i] for i in atoms]
        val = sum(t[0] for t in ts) / len(ts)
        rep = min(atoms, key=lambda i: p[i][1])
        r = p[rep][1]
        s = smap((val, r, p[rep][2], p[rep][3])) if r >= min_r else float("nan")
        reason = heterotopic(mol, atoms[0], atoms[1]) if len(atoms) >= 2 else None
        if reason:
            why.append(reason)
            for i in atoms:
                peaks.append((val, r, s, i, g))
        else:
            peaks.append((val, r, s, rep, None))
    eligible = all(t[1] >= min_r for t in p.values())
    return sorted(peaks, key=lambda t: (t[0], t[3])), eligible, why


class OverlapModelZ:
    """겹침 경험 확률을 (z = |d| / √(s₁² + s₂²) 구간 × 환경 공유 수준)으로 잰다."""

    def __init__(self):
        self.cnt = {}

    @staticmethod
    def z(a, b):
        return abs(b[0] - a[0]) / math.sqrt(a[2] ** 2 + b[2] ** 2)

    def add(self, mol, peaks, shifts):
        ids = env_ids(mol)
        for a, b in zip(peaks, peaks[1:]):
            if a[4] is not None and a[4] == b[4]:
                continue
            if a[3] not in shifts or b[3] not in shifts:
                continue
            ev = round(shifts[a[3]] / ROUND) == round(shifts[b[3]] / ROUND)
            zb = z_bin(self.z(a, b))
            for key in ((zb, k3(shared_level(ids, a[3], b[3]))), (zb, "*")):
                n, e = self.cnt.get(key, (0, 0))
                self.cnt[key] = (n + 1, e + int(ev))

    def prob_pair(self, a, b, k):
        zb = z_bin(self.z(a, b))
        n, e = self.cnt.get((zb, k3(k)), (0, 0))
        if n < MIN_CELL:
            n, e = self.cnt.get((zb, "*"), (0, 0))
        return (e + 0.5) / (n + 1)

    def table(self):
        return {f"{k[0]}|{k[1]}": v for k, v in sorted(self.cnt.items(), key=str)}


def consistency_R4(obs, peaks, T, mol, model, zmodel):
    """model: 3차 OverlapModel(|d| 기반) 또는 None, zmodel: OverlapModelZ 또는 None (둘 중 하나)"""
    n_obs, n_pred = len(obs), len(peaks)
    out = {"n_obs": n_obs, "n_pred": n_pred, "M": None, "P": None, "merges": None}
    if n_obs > n_pred:
        out.update(consistent=False, reason="실측 피크가 후보의 갈릴 수 있는 탄소보다 많음")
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
            k = shared_level(ids, a[3], b[3])
            P *= zmodel.prob_pair(a, b, k) if zmodel else model.prob(b[0] - a[0], k)
    out.update(M=M, P=P, merges=merges)
    if M > T:
        out.update(consistent=False, reason="이동값 차이가 문턱보다 큼")
    elif P < ALPHA:
        out.update(consistent=False, reason=f"우연 겹침 {merges}개가 필요하나 경험 확률이 낮음")
    else:
        out.update(consistent=True, reason="")
    return out

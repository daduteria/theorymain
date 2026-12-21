"""Track A 후보 규칙 (PREREG_A 2절). 4차 파일은 읽기만 한다(import).
A-6: 순서에 매이지 않는 겹침 평가(OVERLAP v4). A-7: 아마이드 β 탄소 갈림(PEAKCOUNT v4)."""
import math
import os
import sys

import numpy as np
from scipy.optimize import linear_sum_assignment

_here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(_here, "..", "nmr_pilot4"))
sys.path.insert(0, os.path.join(_here, "..", "nmr_pilot3"))
from common4 import (Chem, heterotopic, _is_amide_N_pair, dp_match, as_c2, env_ids, shared_level,  # noqa: E402
                     ALPHA)

Z_CAND = 3.0
A6_LIMIT = 50000


# ---------- A-7 ----------
def amide_beta_pair(mol, a, b):
    """a, b가 각각 서로 다른 α 탄소에 붙고, 그 두 α 탄소가 4차 아마이드 N 쌍 조건을 만족한다"""
    na = [n.GetIdx() for n in mol.GetAtomWithIdx(a).GetNeighbors() if n.GetAtomicNum() == 6]
    nb = [n.GetIdx() for n in mol.GetAtomWithIdx(b).GetNeighbors() if n.GetAtomicNum() == 6]
    return any(x != y and _is_amide_N_pair(mol, x, y) for x in na for y in nb)


def heterotopic5(mol, atoms):
    r = heterotopic(mol, atoms[0], atoms[1])
    if r:
        return r
    if any(amide_beta_pair(mol, atoms[0], x) for x in atoms[1:]):
        return "amide-rotation-beta"
    return None


def make_peaks5(mol, pred, smap, min_r):
    """common4.make_peaks4와 같고, 갈림 판단만 heterotopic5"""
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
        reason = heterotopic5(mol, atoms) if len(atoms) >= 2 else None
        if reason:
            why.append(reason)
            for i in atoms:
                peaks.append((val, r, s, i, g))
        else:
            peaks.append((val, r, s, rep, None))
    eligible = all(t[1] >= min_r for t in p.values())
    return sorted(peaks, key=lambda t: (t[0], t[3])), eligible, why


# ---------- A-6 ----------
def _cand(a, b):
    if a[4] is not None and a[4] == b[4]:
        return True
    return abs(b[0] - a[0]) / math.sqrt(a[2] ** 2 + b[2] ** 2) <= Z_CAND


def a6_search(obs, peaks, T, ids, model, alpha):
    """M_σ ≤ T이고 P ≥ α인 겹침 구조가 있는가. 반환 (찾음, 센 구조 수, 한도 초과)"""
    n, m = len(peaks), len(obs)
    obs_a = np.array(obs)
    count = [0]
    nodes = [0]
    found = [False]
    over = [False]

    def pairp(a, b):
        if a[4] is not None and a[4] == b[4]:
            return 1.0
        return model.prob(b[0] - a[0], shared_level(ids, a[3], b[3]))

    def rec(i, groups, P):
        if found[0] or over[0]:
            return
        nodes[0] += 1
        if nodes[0] > 40 * A6_LIMIT:          # 구현 안전장치(부분 구조 수). 걸리면 한도 초과로 센다
            over[0] = True
            return
        if len(groups) + (n - i) < m:
            return
        if i == n:
            if len(groups) != m:
                return
            count[0] += 1
            if count[0] > A6_LIMIT:
                over[0] = True
                return
            C = np.zeros((m, m))
            for gi, g in enumerate(groups):
                for k in g:
                    C[gi] += np.abs(obs_a - peaks[k][0]) / peaks[k][2]
            r, c = linear_sum_assignment(C)
            if C[r, c].sum() / n <= T:
                found[0] = True
            return
        pk = peaks[i]
        if len(groups) < m:
            groups.append([i])
            rec(i + 1, groups, P)
            groups.pop()
        for g in groups:
            last = peaks[g[-1]]
            if not _cand(last, pk):
                continue
            q = P * pairp(last, pk)
            if q < alpha:
                continue
            g.append(i)
            rec(i + 1, groups, q)
            g.pop()

    rec(0, [], 1.0)
    return found[0], count[0], over[0]


def consistency5(obs, peaks, T, mol, model, alpha=ALPHA, a6=False):
    """4차 consistency_R4(겹침 모형 d)와 같다. alpha를 바꿀 수 있고(A-0), a6=True면 A-6 탐색을 더한다."""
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
            P *= model.prob(b[0] - a[0], shared_level(ids, a[3], b[3]))
    out.update(M=M, P=P, merges=merges)
    if M > T:
        out.update(consistent=False, reason="이동값 차이가 문턱보다 큼")
    elif P >= alpha:
        out.update(consistent=True, reason="")
    else:
        if a6:
            ok, cnt, over = a6_search(obs, peaks, T, ids, model, alpha)
            out.update(a6_structures=cnt, a6_limit=over, a6_rescued=ok)
            if ok:
                out.update(consistent=True, reason="")
                return out
        out.update(consistent=False, reason=f"우연 겹침 {merges}개가 필요하나 경험 확률이 낮음")
    return out

"""6차 Track 6B 공용 (PREREG_6B). 1–5차 파일은 import만 한다(수정 없음)."""
import math
import os
import sys
import time

import numpy as np
from scipy.optimize import linear_sum_assignment
from scipy.stats import beta

_here = os.path.dirname(os.path.abspath(__file__))
P5 = os.path.normpath(os.path.join(_here, "..", "..", "nmr_pilot5"))
for sub in ("", "../nmr_pilot4", "../nmr_pilot3", "../nmr_pilot2", "../nmr_pilot"):
    sys.path.insert(0, os.path.normpath(os.path.join(P5, sub)))

from xcommon5 import load_recs, splits  # noqa: E402
from build3 import make_smap  # noqa: E402
from common4 import Chem, distinct_peaks, dp_match, as_c2, env_ids, shared_level, ALPHA  # noqa: E402
from arules5 import make_peaks5, _cand, A6_LIMIT, Z_CAND  # noqa: E402
import arules5  # noqa: E402
import judge5  # noqa: E402,F401  (criteria5 등록)
import judge4  # noqa: E402
from common import CONTROLS  # noqa: E402,F401

MIN_R = 1


def splits_cached(recs, cache):
    """색인만 캐시한다. 주의(AUF-27): splits()는 선정 경로에서 분자 객체의 입체 상태를 바꾸고 A-67 판정이 그 상태에 의존한다.
    판정을 돌리는 실행에서는 이 함수를 쓰지 말고 splits()를 직접 부른다. 이 함수는 색인만 필요한 보조 분석용이다."""
    import pickle
    if cache and os.path.exists(cache):
        return pickle.load(open(cache, "rb"))
    S = splits(recs)
    keep = {k: S[k] for k in ("cal", "dev", "test", "confirm", "excluded")}
    if cache:
        pickle.dump(keep, open(cache, "wb"))
    return keep
SQ = math.sqrt(math.pi / 2)


def ci(x, n):
    if n == 0:
        return [None, None]
    lo = 0.0 if x == 0 else float(beta.ppf(0.025, x, n - x + 1))
    hi = 1.0 if x == n else float(beta.ppf(0.975, x + 1, n - x))
    return [lo, hi]


def cp_lower1(x, n):
    return 0.0 if x == 0 else float(beta.ppf(0.05, x, n - x + 1))


def cp_upper1(x, n):
    return 1.0 if x == n else float(beta.ppf(0.95, x + 1, n - x))


# ---------- 잔차와 척도 ----------
def residuals(d, recs, idx):
    """[(r, 탄소 종류, e, 분자 번호, 원자)]  r_used ≥ 1"""
    out = []
    for k, i in enumerate(idx):
        mol, sh = recs[i][2], recs[i][3]
        p = d["pred"].predict(mol)
        for j, v in sh.items():
            val, r, n, cls = p[j]
            if r >= MIN_R:
                out.append((r, cls, v - val, k, j))
    return out


def scale_maps(res):
    """build5와 같은 칸 규칙(칸 n ≥ 30이면 칸 값, 아니면 (r, *))으로 네 척도"""
    cells = {}
    for r, cls, e, _, _ in res:
        cells.setdefault((r, cls), []).append(e)
        cells.setdefault((r, "*"), []).append(e)
    fns = {"S0_MAE": lambda a: float(np.mean(np.abs(a))),
           "S1_SD": lambda a: float(np.std(a, ddof=1)),
           "S2_MAD": lambda a: float(1.4826 * np.median(np.abs(a - np.median(a)))),
           "S3_q68": lambda a: float(np.percentile(np.abs(a), 68.27))}
    maps = {}
    for name, f in fns.items():
        m = {k: f(np.array(v)) for k, v in cells.items() if k[1] == "*"}
        m.update({k: f(np.array(v)) for k, v in cells.items() if k[1] != "*" and len(v) >= 30})
        maps[name] = m
    return maps


def calibrate_T(d, recs, cal_idx, smap):
    Ms = []
    for i in cal_idx:
        mol, sh = recs[i][2], recs[i][3]
        pk, ok, _ = make_peaks5(mol, d["pred"], smap, MIN_R)
        if not ok:
            continue
        obs = distinct_peaks(sh.values())
        if len(obs) <= len(pk):
            c, _ = dp_match(obs, as_c2(pk))
            Ms.append(c / len(pk))
    return float(np.percentile(Ms, 95)), len(Ms)


# ---------- A-6 최소 비용 탐색 (M_σ*) ----------
def a6_min(obs, peaks, ids, model, alpha, zc=Z_CAND, limit=A6_LIMIT, stop_at=None):
    """허용 겹침 구조 중 최소 Hungarian 비용/n. 반환 (최소값 또는 None, 센 구조 수, 중단 여부).
    stop_at이 있으면 그 값 이하를 찾는 즉시 멈춘다(판정용)."""
    n, m = len(peaks), len(obs)
    obs_a = np.array(obs)
    st = {"count": 0, "nodes": 0, "best": None, "over": False, "stop": False}

    def cand(a, b):
        if a[4] is not None and a[4] == b[4]:
            return True
        return abs(b[0] - a[0]) / math.sqrt(a[2] ** 2 + b[2] ** 2) <= zc

    def pairp(a, b):
        if a[4] is not None and a[4] == b[4]:
            return 1.0
        return model.prob(b[0] - a[0], shared_level(ids, a[3], b[3]))

    def rec(i, groups, P):
        if st["over"] or st["stop"]:
            return
        st["nodes"] += 1
        if st["nodes"] > 40 * limit:
            st["over"] = True
            return
        if len(groups) + (n - i) < m:
            return
        if i == n:
            if len(groups) != m:
                return
            st["count"] += 1
            if st["count"] > limit:
                st["over"] = True
                return
            C = np.zeros((m, m))
            for gi, g in enumerate(groups):
                for k in g:
                    C[gi] += np.abs(obs_a - peaks[k][0]) / peaks[k][2]
            r, c = linear_sum_assignment(C)
            v = C[r, c].sum() / n
            if st["best"] is None or v < st["best"]:
                st["best"] = v
            if stop_at is not None and v <= stop_at:
                st["stop"] = True
            return
        pk = peaks[i]
        if len(groups) < m:
            groups.append([i])
            rec(i + 1, groups, P)
            groups.pop()
        for g in groups:
            last = peaks[g[-1]]
            if not cand(last, pk):
                continue
            q = P * pairp(last, pk)
            if q < alpha:
                continue
            g.append(i)
            rec(i + 1, groups, q)
            g.pop()

    rec(0, [], 1.0)
    return st["best"], st["count"], st["over"]


# ---------- 일치 판정 변형 ----------
def consistency6(obs, peaks, mol, model, T, mode="V0", T_sig=None, zc=Z_CAND, alpha=ALPHA):
    """V0: 5차 consistency5(a6=True)와 같은 논리를 다시 구현(zc만 바꿀 수 있음).
    V1: A-6 구제 조건 M_σ ≤ T_σ.  V1b: dp 경로 없이 M_σ* ≤ T_σ만."""
    n_obs, n_pred = len(obs), len(peaks)
    out = {"n_obs": n_obs, "n_pred": n_pred, "M": None, "P": None, "merges": None, "a6_structures": 0, "a6_limit": False}
    if n_obs > n_pred:
        out.update(consistent=False, reason="실측 피크가 후보의 갈릴 수 있는 탄소보다 많음")
        return out
    ids = env_ids(mol)
    if mode == "V1b":
        stop = T_sig
        best, cnt, over = a6_min(obs, peaks, ids, model, alpha, zc, stop_at=stop)
        out.update(M=best, a6_structures=cnt, a6_limit=over)
        ok = best is not None and best <= T_sig
        out.update(consistent=ok, reason="" if ok else ("허용 겹침 구조 없음" if best is None else "M_σ*가 T_σ보다 큼"))
        return out
    c, path = dp_match(obs, as_c2(peaks))
    M = c / n_pred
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
        return out
    if P >= alpha:
        out.update(consistent=True, reason="")
        return out
    thr = T if mode in ("V0", "V2z") else T_sig
    best, cnt, over = a6_min(obs, peaks, ids, model, alpha, zc, stop_at=thr)
    out.update(a6_structures=cnt, a6_limit=over, a6_rescued=best is not None and best <= thr)
    if out["a6_rescued"]:
        out.update(consistent=True, reason="")
    else:
        out.update(consistent=False, reason=f"우연 겹침 {merges}개가 필요하나 경험 확률이 낮음")
    return out


class Cfg6:
    """judge4.judge_one이 요구하는 꼴(peaks, cons, cites, pred, purpose)"""

    def __init__(self, name, d, smap, T, mode="V0", T_sig=None, zc=Z_CAND):
        self.c, self.pred, self.smap, self.T, self.mode, self.T_sig, self.zc = name, d["pred"], smap, T, mode, T_sig, zc
        self.model = d["models"]["dia5"]
        self.purpose = "comparison"

    def peaks(self, mol):
        return make_peaks5(mol, self.pred, self.smap, MIN_R)

    def cons(self, obs, pk, mol):
        return consistency6(obs, pk, mol, self.model, self.T, self.mode, self.T_sig, self.zc)

    def cites(self):
        return [{"id": "PRED-P2", "version": 1}, {"id": "MATCH-M", "version": 1},
                {"id": "PEAKCOUNT", "version": 4}, {"id": "OVERLAP", "version": 4}]


# ---------- 조건부 판정 (PSB-05) ----------
def cond_ok(kind, method, strict=True):
    sol = method.get("solvent") not in ("unknown", "1", None)
    tmp = method.get("temperature_K") not in ("unknown", None)
    if kind == "양성자화 상태":
        return False if strict else sol          # nmrshiftdb2에는 pH 필드가 없다
    if kind == "호변이성체":
        return (sol and tmp) if strict else sol
    return True


def apply_conditions(rs, rows_method, strict=True):
    moved = {}
    for r in rs:
        me = rows_method[r["id"]]
        for p in r["pairs"]:
            if p["kind"] in ("양성자화 상태", "호변이성체") and not cond_ok(p["kind"], me, strict):
                if not p["verdict"].startswith("보류"):
                    moved.setdefault(p["kind"], {}).setdefault(p["verdict"], 0)
                    moved[p["kind"]][p["verdict"]] += 1
                    p["verdict"] = "보류(조건 미확인)"
                    p["cond_pending"] = True
    return moved


# ---------- 지표 (PSB-06) ----------
def metrics(rs, secs):
    xs = [r for r in rs if r["eligible"]]
    xc = sum(1 for r in xs if r["cons"]["consistent"])
    allp = [(r, p) for r in rs for p in r["pairs"]]
    ne = [(r, p) for r, p in allp if p["kind"] != "거울상"]
    judged = [(r, p) for r, p in ne if r["eligible"] and p.get("eligible") and not p.get("cond_pending")]
    tc = [(r, p) for r, p in judged if r["cons"]["consistent"]]
    rej = sum(1 for r, p in tc if not p["cons"]["consistent"])
    acc_all = sum(1 for r, p in judged if p["cons"]["consistent"])
    acc_tc = len(tc) - rej
    ti = [(r, p) for r, p in judged if not r["cons"]["consistent"]]
    acc_ti = sum(1 for r, p in ti if p["cons"]["consistent"])
    comp_dp = {r["id"] for r, p in judged}
    comp_danger = {r["id"] for r, p in ti if p["cons"]["consistent"]}
    cnt = lambda v: sum(1 for r, p in ne if p["verdict"] == v)
    hold = sum(1 for r, p in allp if p["verdict"].startswith("보류"))
    a6s = [x for r in rs for x in [r["cons"]] + [p["cons"] for p in r["pairs"]] if x]
    sep, ns = cnt("가름"), cnt("가를 수 없음")
    return {
        "n_compounds": len(rs),
        "true_match": [xc, len(xs), xc / len(xs), cp_lower1(xc, len(xs))] + ci(xc, len(xs)),
        "alt_rejection": [rej, len(tc), rej / len(tc) if tc else None] + ci(rej, len(tc)),
        "false_alt_acceptance_all": [acc_all, len(judged), acc_all / len(judged) if judged else None] + ci(acc_all, len(judged)),
        "false_alt_acceptance_given_true_consistent": [acc_tc, len(tc), acc_tc / len(tc) if tc else None],
        "false_alt_acceptance_given_true_inconsistent": [acc_ti, len(ti), acc_ti / len(ti) if ti else None],
        "danger_compounds": [len(comp_danger), len(comp_dp), cp_upper1(len(comp_danger), len(comp_dp))],
        "separated_ratio": [sep, len(ne), sep / len(ne)],
        "not_separable_ratio": [ns, len(ne), ns / len(ne)],
        "undecidable_ratio": [cnt("판정 불가"), len(ne), cnt("판정 불가") / len(ne)],
        "hold_rate_pairs": [hold, len(allp), hold / len(allp)],
        "true_abstain": [len(rs) - len(xs), len(rs)],
        "applicability": [len(xs), len(rs), len(xs) / len(rs)],
        "CQ3_coverage": [sep + ns, len(ne), (sep + ns) / len(ne)],
        "cost": {"seconds_total": secs, "seconds_per_compound": secs / len(rs),
                 "a6_structures": sum(x.get("a6_structures", 0) or 0 for x in a6s),
                 "a6_limit_hits": sum(1 for x in a6s if x.get("a6_limit"))},
        "record_errors": sum(len(r["record_errors"]) for r in rs),
    }


def run_cfg(cfg, rows):
    t = time.time()
    rs = [judge4.judge_one(cfg, rid, mol, sh, me, ob) for rid, mol, sh, me, ob in rows]
    return rs, time.time() - t

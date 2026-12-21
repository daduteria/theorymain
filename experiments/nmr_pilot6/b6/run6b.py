"""6차 Track 6B 분석 실행 (PREREG_6B PSB-01–07). 보정·개발 자료만 쓴다.
사용: python run6b.py <build5.pkl> <recs.pkl> <저장소 밖 작업 폴더> <요약 출력 폴더(저장소 안)>"""
import os
# fork 뒤 OpenMP 교착 방지(빠른 시험에서 작업자 4개가 CPU 0%로 멈춤): 스레드 1개로 고정
for _v in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_v] = "1"
import json
import math
import pickle
import random
import sys
import time
from multiprocessing import Pool

import numpy as np

from common6 import (load_recs, splits, make_smap, residuals, scale_maps, calibrate_T, a6_min, Cfg6, run_cfg, metrics,
                     apply_conditions, make_peaks5, distinct_peaks, dp_match, as_c2, env_ids, ALPHA, MIN_R, SQ, Z_CAND,
                     ci)
from scipy.stats import skew, kurtosis, pearsonr, spearmanr

pkl, cache, work, outdir = sys.argv[1:5]
os.makedirs(work, exist_ok=True)
os.makedirs(outdir, exist_ok=True)
D = pickle.load(open(pkl, "rb"))
RECS = load_recs(None, cache)
S = splits(RECS)   # 캐시를 쓰지 않는다: splits()의 선정 경로가 분자 객체 상태를 바꾸고 판정이 그 상태에 의존한다(AUF-27)
CAL = [i for _, i in S["cal"]]
DEV = [i for _, i in S["dev"]]
if os.environ.get("QUICK"):
    CAL, DEV = CAL[:60], DEV[:40]
assert not ({RECS[i][0] for i in DEV} & {RECS[i][0] for _, i in S["confirm"]}), "확증 겹침"
ROWS = [(RECS[i][0], RECS[i][2], RECS[i][3], RECS[i][4], RECS[i][5]) for i in DEV]
METH = {RECS[i][0]: RECS[i][4] for i in DEV}
log = lambda *a: print(time.strftime("%H:%M:%S"), *a, flush=True)
def _np(o):
    if isinstance(o, np.generic):
        return o.item()
    raise TypeError(type(o).__name__)


dump = lambda name, obj: json.dump(obj, open(os.path.join(outdir, name), "w"), ensure_ascii=False, indent=1, default=_np)

# ---------- PSB-01 ----------
res = residuals(D, RECS, CAL)
cells = {}
for r, cls, e, k, j in res:
    cells.setdefault(f"{r}|{cls}", []).append(e)
    cells.setdefault(f"{r}|*", []).append(e)
tab = {}
for key, v in sorted(cells.items()):
    a = np.array(v)
    mae, sd = float(np.mean(np.abs(a))), float(np.std(a, ddof=1)) if len(a) > 1 else float("nan")
    tab[key] = {"n": len(a), "mean": float(a.mean()), "median": float(np.median(a)), "MAE": mae, "SD": sd,
                "MADn": float(1.4826 * np.median(np.abs(a - np.median(a)))), "SD_over_MAE": sd / mae if mae else None,
                "skew": float(skew(a)) if len(a) > 2 else None, "ex_kurtosis": float(kurtosis(a)) if len(a) > 3 else None,
                "q_abs": {q: float(np.percentile(np.abs(a), q)) for q in (68.27, 90, 95, 99)}}
spec = [k for k in tab if not k.endswith("|*")]
tot = sum(tab[k]["n"] for k in spec)
ordered = sorted(spec, key=lambda k: -tab[k]["n"])
cum, big = 0, []
for k in ordered:
    big.append(k); cum += tab[k]["n"]
    if cum >= 0.8 * tot:
        break
normal_ok = all(abs(tab[k]["SD_over_MAE"] - SQ) <= 0.10 and abs(tab[k]["ex_kurtosis"]) <= 1 for k in big)
# 분자 내 ICC
bym = {}
for r, cls, e, k, j in res:
    bym.setdefault(k, []).append(e)
grp = [np.array(v) for v in bym.values() if len(v) >= 2]
N = sum(len(g) for g in grp); kk = len(grp); mean = sum(g.sum() for g in grp) / N
ssb = sum(len(g) * (g.mean() - mean) ** 2 for g in grp); ssw = sum(((g - g.mean()) ** 2).sum() for g in grp)
n0 = (N - sum(len(g) ** 2 for g in grp) / N) / (kk - 1)
msb, msw = ssb / (kk - 1), ssw / (N - kk)
icc = (msb - msw) / (msb + (n0 - 1) * msw)
# 정렬상 이웃 예측 피크 잔차 상관 (대표 원자)
smap0 = make_smap(D["em"])
ea, eb = [], []
for i in CAL:
    mol, sh = RECS[i][2], RECS[i][3]
    pk, ok, _ = make_peaks5(mol, D["pred"], smap0, MIN_R)
    if not ok:
        continue
    for a, b in zip(pk, pk[1:]):
        if a[3] in sh and b[3] in sh and not (a[4] is not None and a[4] == b[4]):
            ea.append(sh[a[3]] - a[0]); eb.append(sh[b[3]] - b[0])
psb01 = {"cells": tab, "cells_covering_80pct": big, "normal_conversion_supported": normal_ok, "rule": "|SD/MAE-1.2533|<=0.10 and |exkurt|<=1",
         "molecule_ICC": icc, "n_carbons": len(res), "n_molecules": kk,
         "adjacent_residual_corr": {"n": len(ea), "pearson": float(pearsonr(ea, eb)[0]), "spearman": float(spearmanr(ea, eb)[0])}}
dump("psb01_residuals.json", psb01)
log("PSB-01", normal_ok, round(icc, 3), psb01["adjacent_residual_corr"])

# ---------- PSB-04 (겹침 사건, 보정 자료) ----------
EDGES = [0.1, 0.25, 0.5, 1.0, 2.0, 4.0]
import bisect  # noqa: E402
binf = lambda d: bisect.bisect_right(EDGES, abs(d))
cnt = {}
tab2 = {"round&win": 0, "round&~win": 0, "~round&win": 0, "~round&~win": 0}
split_pairs = [0, 0]
triples = []   # 분자별 [(E_ab, E_bc)]
mol_pairs = []
for i in CAL:
    mol, sh = RECS[i][2], RECS[i][3]
    pk, ok, _ = make_peaks5(mol, D["pred"], smap0, MIN_R)
    if not ok:
        continue
    vals = [sh.get(p[3]) for p in pk]
    rows = []
    for a in range(len(pk)):
        for b in range(a + 1, len(pk)):
            if vals[a] is None or vals[b] is None:
                continue
            er = round(vals[a] / 0.1) == round(vals[b] / 0.1)
            ew = abs(vals[a] - vals[b]) < 0.1
            if pk[a][4] is not None and pk[a][4] == pk[b][4]:
                split_pairs[0] += 1; split_pairs[1] += int(er)
                continue
            tab2[("round" if er else "~round") + "&" + ("win" if ew else "~win")] += 1
            gap = "adj" if b == a + 1 else "nonadj"
            key = (gap, binf(pk[b][0] - pk[a][0]))
            c = cnt.setdefault(key, {"n": 0, "round": 0, "win": 0, "le05": 0, "same": 0})
            c["n"] += 1; c["round"] += int(er); c["win"] += int(ew)
            c["le05"] += int(abs(vals[a] - vals[b]) <= 0.05); c["same"] += int(vals[a] == vals[b])
            rows.append((gap, key[1], int(er)))
    mol_pairs.append(rows)
    t = []
    for a in range(len(pk) - 2):
        trio = pk[a:a + 3]
        if any(vals[a + q] is None for q in range(3)):
            continue
        if any(trio[q][4] is not None and trio[q][4] == trio[q + 1][4] for q in range(2)):
            continue
        e1 = round(vals[a] / 0.1) == round(vals[a + 1] / 0.1)
        e2 = round(vals[a + 1] / 0.1) == round(vals[a + 2] / 0.1)
        t.append((int(e1), int(e2)))
    triples.append(t)


def indep_ratio(tr):
    flat = [x for t in tr for x in t]
    if not flat:
        return None
    p1 = sum(a for a, b in flat) / len(flat); p2 = sum(b for a, b in flat) / len(flat)
    p12 = sum(a * b for a, b in flat) / len(flat)
    return p12 / (p1 * p2) if p1 * p2 > 0 else None


rng = random.Random(20261221)
boots = []
for _ in range(2000):
    smp = [triples[rng.randrange(len(triples))] for _ in triples]
    v = indep_ratio(smp)
    if v is not None:
        boots.append(v)
boots.sort()
bins_out = {}
nonadj_flag = []
for b in range(7):
    A = cnt.get(("adj", b), {"n": 0, "round": 0}); B = cnt.get(("nonadj", b), {"n": 0, "round": 0})
    ca = ci(A["round"], A["n"]); pb = B["round"] / B["n"] if B["n"] else None
    outside = pb is not None and ca[0] is not None and not (ca[0] <= pb <= ca[1])
    nonadj_flag.append(outside)
    bins_out[str(b)] = {"adj": A, "adj_round_ci95": ca, "nonadj": B, "nonadj_round_rate": pb, "nonadj_outside_adj_ci": outside}
model_cnt = {k: v for k, v in D["models"]["dia5"].table().items() if k.endswith("|*")}
psb04 = {"round_vs_window": tab2, "bins_by_gap": bins_out, "bin_edges_ppm": EDGES,
         "split_pairs_round_equal": split_pairs,
         "independence_ratio": indep_ratio(triples), "independence_ratio_ci95": [boots[int(0.025 * len(boots))], boots[int(0.975 * len(boots)) - 1]],
         "n_triples": sum(len(t) for t in triples),
         "nonadjacent_unsupported": any(nonadj_flag), "independence_rejected": not (boots[int(0.025 * len(boots))] <= 1 <= boots[int(0.975 * len(boots)) - 1]),
         "frozen_model_pooled_counts_for_check": model_cnt,
         "unidentifiable_from_lists": ["화학적 등가 대 우연 일치", "유한 선폭 분리 불가", "디지털 샘플링 제한", "검출 실패"]}
dump("psb04_overlap_events.json", psb04)
log("PSB-04", tab2, psb04["independence_ratio"], psb04["independence_ratio_ci95"], nonadj_flag)

# ---------- 척도와 문턱 보정 (PSB-02·03) ----------
maps = scale_maps(res)
maps["S0_MAE"] = dict(D["em"])            # 동결 em 그대로(재계산값과 같은지 아래에서 확인)
_re = scale_maps(res)["S0_MAE"]
em_check = max(abs(_re[k] - D["em"][k]) for k in D["em"] if k in _re)
Ts = {}
for name, m in maps.items():
    Ts[name] = calibrate_T(D, RECS, CAL, make_smap(m))
log("T", Ts, "em_check", em_check)

# M_σ* 보정
model = D["models"]["dia5"]
msig, mdp, cens = [], [], 0
t0 = time.time()
for i in CAL:
    mol, sh = RECS[i][2], RECS[i][3]
    pk, ok, _ = make_peaks5(mol, D["pred"], smap0, MIN_R)
    if not ok:
        continue
    obs = distinct_peaks(sh.values())
    if len(obs) > len(pk):
        continue
    best, c_, over = a6_min(obs, pk, env_ids(mol), model, ALPHA)
    c, _ = dp_match(obs, as_c2(pk))
    cens += int(over)
    mdp.append(c / len(pk)); msig.append(best)
ok_pairs = [(a, b) for a, b in zip(mdp, msig) if b is not None]
T_sig = float(np.percentile([b for a, b in ok_pairs], 95))
psb03_cal = {"n": len(mdp), "n_no_admissible_structure": sum(1 for b in msig if b is None), "n_censored_limit": cens,
             "T_dp": Ts["S0_MAE"][0], "T_sigma": T_sig, "seconds": time.time() - t0,
             "median_M_dp": float(np.median([a for a, b in ok_pairs])), "median_M_sigma": float(np.median([b for a, b in ok_pairs])),
             "share_Msig_lt_Mdp": sum(1 for a, b in ok_pairs if b < a - 1e-12) / len(ok_pairs)}
log("PSB-03 cal", psb03_cal)

# ---------- 개발 자료 변형 판정 (PSB-02·03·05·06) ----------
VARIANTS = {
    "V0": ("S0_MAE", "V0", Z_CAND), "V1": ("S0_MAE", "V1", Z_CAND), "V1b": ("S0_MAE", "V1b", Z_CAND),
    "V2z": ("S0_MAE", "V2z", Z_CAND * SQ), "S1": ("S1_SD", "V0", Z_CAND), "S2": ("S2_MAD", "V0", Z_CAND),
    "S3": ("S3_q68", "V0", Z_CAND)}


def job(name):
    sc, mode, zc = VARIANTS[name]
    cfg = Cfg6(name, D, make_smap(maps[sc]), Ts[sc][0], mode, T_sig, zc)
    rs, secs = run_cfg(cfg, ROWS)
    comp = {r["id"]: [r["eligible"], (r["cons"] or {}).get("consistent"), [p["verdict"] for p in r["pairs"]]] for r in rs}
    pickle.dump(rs, open(os.path.join(work, f"rs_{name}.pkl"), "wb"))
    return name, metrics(rs, secs), comp


with Pool(4) as pool:
    outs = pool.map(job, list(VARIANTS))
M = {n: m for n, m, c in outs}
COMP = {n: c for n, m, c in outs}
json.dump(COMP, open(os.path.join(work, "dev_compounds.json"), "w"), ensure_ascii=False, default=_np)
# V5, V5w: V0 판정에 조건 적용
for nm, strict in (("V5", True), ("V5w", False)):
    rs = pickle.load(open(os.path.join(work, "rs_V0.pkl"), "rb"))
    moved = apply_conditions(rs, METH, strict)
    M[nm] = metrics(rs, M["V0"]["cost"]["seconds_total"])
    M[nm]["moved_to_pending"] = moved
# V0 재현 확인: 5차 동결 A-67 개발 결과와 같은가
ta = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "nmr_pilot5", "results", "trackA", "trackA_summary.json")))
v0_reproduces = (M["V0"]["true_match"][:2] == ta["dev"]["A67"]["Q1"][:2]) and (M["V0"]["danger_compounds"][:2] == ta["dev"]["A67"]["risk"][:2])

# 후보 지정 규칙 (PREREG 3절)
base = M["V0"]
cand = {}
for n in ("V1", "V1b", "V2z", "S1", "S2", "S3"):
    m = M[n]
    c1 = m["true_match"][2] >= base["true_match"][2] - 0.01
    c2 = m["danger_compounds"][0] <= base["danger_compounds"][0]
    c3 = m["alt_rejection"][2] >= base["alt_rejection"][2] - 0.01
    cand[n] = {"c1_true_match": c1, "c2_danger": c2, "c3_alt_rejection": c3, "meets_1_3": c1 and c2 and c3}

dump("psb02_03_05_06_dev_metrics.json", {"T": {k: {"T": v[0], "n_cal": v[1]} for k, v in Ts.items()}, "em_recompute_maxdiff": em_check,
                                       "scale_maps": {k: {f"{a}|{b}": v for (a, b), v in m.items()} for k, m in maps.items()},
                                       "psb03_cal": psb03_cal, "variants": {k: list(v) for k, v in VARIANTS.items()},
                                       "metrics": M, "v0_reproduces_frozen_A67_dev": v0_reproduces, "candidate_rule": cand})
log("dev", {k: (v["true_match"][:3], v["danger_compounds"][:2], v["alt_rejection"][:3]) for k, v in M.items()}, v0_reproduces)

# ---------- PSB-07 설계 효과 두 식 (개발 V0) ----------
from rdkit import DataStructs  # noqa: E402
from rdkit.Chem import rdFingerprintGenerator  # noqa: E402
from rdkit.ML.Cluster import Butina  # noqa: E402
from rdkit.Chem.Scaffolds import MurckoScaffold  # noqa: E402
from rdkit import Chem  # noqa: E402

rs = pickle.load(open(os.path.join(work, "rs_V0.pkl"), "rb"))
el = [(r, RECS[i][2]) for r, i in zip(rs, DEV) if r["eligible"]]
gen = rdFingerprintGenerator.GetMorganGenerator(radius=2, fpSize=2048)
fps = [gen.GetFingerprint(m) for _, m in el]
dist = []
for a in range(1, len(fps)):
    dist.extend(1 - v for v in DataStructs.BulkTanimotoSimilarity(fps[a], fps[:a]))
lab = [0] * len(fps)
for ci_, c in enumerate(Butina.ClusterData(dist, len(fps), 0.4, isDistData=True)):
    for x in c:
        lab[x] = ci_
mur = {}
mlab = [mur.setdefault(MurckoScaffold.MurckoScaffoldSmiles(mol=m) or "", len(mur)) for _, m in el]


def deff2(labels):
    g = {}
    for (r, _), l in zip(el, labels):
        g.setdefault(l, []).append(1 if r["cons"]["consistent"] else 0)
    v = [np.array(x, float) for x in g.values()]
    N, k = sum(len(x) for x in v), len(v)
    mu = sum(x.sum() for x in v) / N
    ssb = sum(len(x) * (x.mean() - mu) ** 2 for x in v); ssw = sum(((x - x.mean()) ** 2).sum() for x in v)
    n0 = (N - sum(len(x) ** 2 for x in v) / N) / (k - 1)
    msb, msw = ssb / (k - 1), ssw / max(N - k, 1)
    icc = (msb - msw) / (msb + (n0 - 1) * msw) if (msb + (n0 - 1) * msw) > 0 else 0.0
    mbar, mk = N / k, sum(len(x) ** 2 for x in v) / N
    return {"clusters": k, "max": max(len(x) for x in v), "icc": icc, "m_mean": mbar, "m_kish": mk,
            "deff_mean_formula": 1 + (mbar - 1) * icc, "deff_kish_formula": 1 + (mk - 1) * icc}


dump("psb07_deff.json", {"set": "dev (V0 판정)", "n_eligible": len(el), "butina_0.4": deff2(lab), "murcko": deff2(mlab)})
log("PSB-07 done")

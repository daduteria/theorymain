"""X2: Track B 진단 (PREREG_X 4절). 배정은 진단에만 쓴다. 판정은 4차 구성 B 그대로(p4.pkl).
사용: python x2_diag.py <p4.pkl> <캐시 recs.pkl> <출력 요약.json> [<화합물별 출력(저장소 밖)>]"""
import json
import math
import pickle
import sys
from collections import Counter, defaultdict

from xcommon5 import load_recs, splits
import judge4
from common4 import (Chem, distinct_peaks, dp_match, as_c2, env_ids, shared_level, fill_by_symmetry,
                     eligible_mol, skeleton, ROUND)

TAUT = [Chem.MolFromSmarts(s) for s in ("[CX3](=O)[NX3]", "[OX2H][c]~[n]", "[CX3]=[NX2]",
                                        "[CX3](=O)[CX4;!H0][CX3]=O", "[OX2H][CX3]=[CX3]")]
rnd = lambda v: round(v / ROUND)


def peak_units(mol, pk):
    ranks = list(Chem.CanonicalRankAtoms(mol, breakTies=False))
    out = []
    for val, r, s, rep, g in pk:
        atoms = [rep] if g is not None else [a.GetIdx() for a in mol.GetAtoms() if ranks[a.GetIdx()] == ranks[rep]]
        out.append({"val": val, "r": r, "s": s, "rep": rep, "g": g, "atoms": atoms,
                    "unit": ("g", g) if g is not None else ("r", ranks[rep])})
    return out


def diag_one(cfg, rid, mol, sh):
    obs = distinct_peaks(sh.values())
    pk, ok, _ = cfg.peaks(mol)
    if not ok:
        return None
    c = cfg.cons(obs, pk, mol)
    U = peak_units(mol, pk)
    filled = fill_by_symmetry(mol, sh)
    pred = cfg.pred.predict(mol)
    for u in U:
        vs = [filled[a] for a in u["atoms"]]
        u["asg"] = sum(vs) / len(vs)
        u["err"] = max(abs(filled[a] - pred[a][0]) for a in u["atoms"])
        at = mol.GetAtomWithIdx(u["rep"])
        u["arom"], u["nH"] = at.GetIsAromatic(), at.GetTotalNumHs()
    ids = env_ids(mol)
    d = {"id": rid, "consistent": c["consistent"], "reason": c["reason"], "n_obs": c["n_obs"], "n_pred": c["n_pred"]}
    # 판정 겹침 쌍
    jm = []
    if c["n_obs"] <= c["n_pred"]:
        _, path = dp_match(obs, as_c2(pk))
        for i in range(1, len(pk)):
            if path[i] == path[i - 1]:
                a, b = U[i - 1], U[i]
                if a["g"] is not None and a["g"] == b["g"]:
                    continue
                jm.append({"z": abs(b["val"] - a["val"]) / math.sqrt(a["s"] ** 2 + b["s"] ** 2),
                           "dpred": abs(b["val"] - a["val"]), "data": rnd(a["asg"]) == rnd(b["asg"]),
                           "k": shared_level(ids, a["rep"], b["rep"]), "err": max(a["err"], b["err"]),
                           "r": min(a["r"], b["r"]), "arom": a["arom"] and b["arom"]})
        # M 기여 상위 3
        contrib = sorted(((abs(obs[path[i]] - pk[i][0]) / pk[i][2], i) for i in range(len(pk))), reverse=True)[:3]
        d["topM"] = [{"r": U[i]["r"], "arom": U[i]["arom"], "nH": U[i]["nH"], "err": U[i]["err"]} for _, i in contrib]
    d["jm"] = jm
    # 같은 값 덩어리 (서로 다른 단위 수)
    lump = defaultdict(set)
    for u in U:
        lump[rnd(u["asg"])].add(u["unit"])
    d["max_lump"] = max(len(v) for v in lump.values())
    d["data_merge_pairs"] = sum(len(v) * (len(v) - 1) // 2 for v in lump.values())
    d["integer_values"] = all(float(v).is_integer() for v in sh.values())
    d["high_k"] = any(m["k"] >= 3 for m in jm)
    d["taut"] = any(mol.HasSubstructMatch(p) for p in TAUT)
    # 피크 초과: 같은 비분할 등급 안 배정 차이
    d["intra_split"] = any(u["g"] is None and len(u["atoms"]) > 1 and
                           max(sh.get(a, u["asg"]) for a in u["atoms"]) - min(sh.get(a, u["asg"]) for a in u["atoms"]) > ROUND
                           for u in U)
    return d


def classify(d):
    if any(not m["data"] for m in d["jm"]):
        return "H8-정렬"
    if d["max_lump"] >= 3 or d["integer_values"]:
        return "H7-의심"
    if any(m["z"] > 2 for m in d["jm"]):
        return "H5-예측기"
    return "H1/H7 미식별"


def summarize_set(D):
    out = {}
    ov = [d for d in D if d["reason"].startswith("우연 겹침")]
    out["overlap_fail_n"] = len(ov)
    out["overlap_fail_class"] = dict(Counter(classify(d) for d in ov))
    passed = [d for d in D if d["consistent"] and d["jm"]]
    def flags(G):
        n = len(G)
        return {"n": n, "high_k": sum(d["high_k"] for d in G), "taut": sum(d["taut"] for d in G),
                "max_lump≥3": sum(d["max_lump"] >= 3 for d in G), "integer": sum(d["integer_values"] for d in G),
                "jm_pairs": sum(len(d["jm"]) for d in G), "jm_data_true": sum(m["data"] for d in G for m in d["jm"]),
                "jm_z>2": sum(m["z"] > 2 for d in G for m in d["jm"]),
                "jm_arom": sum(m["arom"] for d in G for m in d["jm"])}
    out["flags_overlap_fail"] = flags(ov)
    out["flags_merge_but_consistent"] = flags(passed)
    th = [d for d in D if d["reason"] == "이동값 차이가 문턱보다 큼"]
    ok = [d for d in D if d["consistent"] and "topM" in d]
    def topm(G):
        xs = [t for d in G for t in d["topM"]]
        n = len(xs) or 1
        return {"n_compounds": len(G), "r_dist": dict(Counter(str(t["r"]) for t in xs)), "arom_frac": sum(t["arom"] for t in xs) / n,
                "nH_dist": dict(Counter(t["nH"] for t in xs)), "mean_err": sum(t["err"] for t in xs) / n,
                "err>5": sum(t["err"] > 5 for t in xs)}
    out["threshold_fail_topM"] = topm(th)
    out["consistent_topM"] = topm(ok)
    ex = [d for d in D if d["reason"].startswith("실측 피크가")]
    out["excess_fail"] = {"n": len(ex), "H4-갈림 부족": sum(d["intra_split"] for d in ex)}
    return out


def h23(recs, S):
    """선택에서 빠진(배정 누락) 기록의 탄소 유형별 누락률 (예약 골격 제외)"""
    acc = {"all": defaultdict(lambda: [0, 0]), "mult": defaultdict(lambda: [0, 0])}
    n_inc = n_comp = 0
    for rid, key, mol, sh, method, obs in recs:
        if not sh or rid in S["excluded"] or skeleton(key) in S["reserve"] or not eligible_mol(mol):
            continue
        if fill_by_symmetry(mol, sh) is not None:
            n_comp += 1
            continue
        n_inc += 1
        ranks = list(Chem.CanonicalRankAtoms(mol, breakTies=False))
        have = {ranks[j] for j in sh}
        for a in mol.GetAtoms():
            if a.GetAtomicNum() != 6:
                continue
            key2 = f"H{a.GetTotalNumHs()}{'ar' if a.GetIsAromatic() else ''}"
            miss = ranks[a.GetIdx()] not in have
            for k in (["all", "mult"] if method["multiplicity_reported"] else ["all"]):
                acc[k][key2][0] += miss
                acc[k][key2][1] += 1
    res = {"records_complete": n_comp, "records_incomplete": n_inc}
    for k, t in acc.items():
        res[k] = {c: {"missing": v[0], "carbons": v[1], "rate": v[0] / v[1]} for c, v in sorted(t.items())}
        h0 = [v for c, v in t.items() if c.startswith("H0")]
        h1 = [v for c, v in t.items() if not c.startswith("H0")]
        r0 = sum(v[0] for v in h0) / max(1, sum(v[1] for v in h0))
        r1 = sum(v[0] for v in h1) / max(1, sum(v[1] for v in h1))
        res[k]["ratio_H0_vs_Hpos"] = r0 / r1 if r1 else None
    return res


def h17(recs, S):
    """같은 InChIKey 독립 기록 쌍에서 겹침 재현율 (예약 골격 제외, 배정 완전 기록만)"""
    groups = defaultdict(list)
    for rid, key, mol, sh, method, obs in recs:
        if not sh or rid in S["excluded"] or skeleton(key) in S["reserve"] or not eligible_mol(mol):
            continue
        f = fill_by_symmetry(mol, sh)
        if f is not None:
            groups[key].append((mol, f))
    n_pairs = rep_ov = tot_ov = rep_near = tot_near = rep_far = tot_far = 0
    for key, L in groups.items():
        if len(L) < 2:
            continue
        (mA, fA), (mB, fB) = L[0], L[1]
        match = mB.GetSubstructMatch(mA)
        if not match:
            continue
        n_pairs += 1
        rA = list(Chem.CanonicalRankAtoms(mA, breakTies=False))
        gA = defaultdict(list)
        for a, v in fA.items():
            gA[rA[a]].append(a)
        reps = [(g, atoms[0]) for g, atoms in gA.items()]
        for i in range(len(reps)):
            for j in range(i + 1, len(reps)):
                a, b = reps[i][1], reps[j][1]
                dA = abs(rnd(fA[a]) - rnd(fA[b]))
                same_B = rnd(fB[match[a]]) == rnd(fB[match[b]])
                if dA == 0:
                    tot_ov += 1; rep_ov += same_B
                elif dA <= 5:
                    tot_near += 1; rep_near += same_B
                else:
                    tot_far += 1; rep_far += same_B
    return {"inchikey_pairs": n_pairs, "overlap_pairs_A": tot_ov, "reproduced_in_B": rep_ov,
            "reproduce_rate": rep_ov / tot_ov if tot_ov else None,
            "near_pairs_A(0<Δ≤0.5ppm)": tot_near, "overlap_in_B_near": rep_near,
            "nonoverlap_pairs_A(Δ>0.5)": tot_far, "overlap_in_B_far": rep_far}


if __name__ == "__main__":
    p4, cache, out = sys.argv[1:4]
    d = pickle.load(open(p4, "rb"))
    cfg = judge4.Config("B", d)
    res = {}
    allD = {}
    for which in ("dev", "test"):
        D = [x for x in (diag_one(cfg, rid, mol, sh) for sk, rid, key, mol, sh, m, o in d[which]) if x]
        allD[which] = D
        res[which] = summarize_set(D)
        res[which]["eligible"] = len(D)
        res[which]["consistent"] = sum(x["consistent"] for x in D)
    recs = load_recs(None, cache)
    S = splits(recs)
    res["H2_H3_incomplete_records"] = h23(recs, S)
    res["H1_H7_duplicate_records"] = h17(recs, S)
    json.dump(res, open(out, "w"), ensure_ascii=False, indent=1, sort_keys=True)
    if len(sys.argv) > 4:
        json.dump(allD, open(sys.argv[4], "w"), ensure_ascii=False)
    print(json.dumps({w: {k: res[w][k] for k in ("eligible", "consistent", "overlap_fail_n", "overlap_fail_class")} for w in ("dev", "test")}, ensure_ascii=False))

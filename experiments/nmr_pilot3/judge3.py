"""3차 판정 (사전등록 4–7절): 구성 ①–⑤ × 새 시험 묶음, 회귀 시험, 기록 검증, 지표·신뢰 한계, 그림.

사용: python judge3.py <p3.pkl> <출력 디렉터리>
"""
import json
import os
import pickle
import sys
from scipy.stats import beta
from common3 import (alternatives, canon, CONTROLS, distinct_peaks, make_peaks,
                     consistency_R1, consistency_R2, consistency_R3)
from build3 import CONFIGS, MIN_R, make_smap
from rules3 import capability, separating_methods, validate_judgment

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

METHOD_ID = "1D-13C-shift"
DATA_VERDICTS = ("가름", "가를 수 없음")
FOCUS = ("20027748", "20032377")
CITES = {"P1": {"id": "PRED-P1", "version": 1}, "P2": {"id": "PRED-P2", "version": 1},
         "R1": [{"id": "MATCH-M", "version": 1}],
         "R2": [{"id": "MATCH-M", "version": 1}, {"id": "PEAKCOUNT", "version": 1}, {"id": "OVERLAP", "version": 1}],
         "R3": [{"id": "MATCH-M", "version": 1}, {"id": "PEAKCOUNT", "version": 2}, {"id": "OVERLAP", "version": 2}]}
UNVERIFIED_BASE = ["겹침 사이 독립(R3)", "획득 방식(FT) 미확인"]


def cp_upper(k, n):
    return None if n == 0 else (1.0 if k == n else float(beta.ppf(0.95, k + 1, n - k)))


def cp_lower(k, n):
    return None if n == 0 else (0.0 if k == 0 else float(beta.ppf(0.05, k, n - k + 1)))


class Config:
    def __init__(self, c, d):
        self.c = c
        self.pn, self.rn = CONFIGS[c]
        self.pred = d["preds"][self.pn]
        self.smap = make_smap(d["errmaps"][self.pn])
        self.model = d["models"][self.pn]
        self.T = d["T"][c]
        self.min_r = MIN_R[self.pn]
        self.purpose = "judgment" if c == 5 else "comparison"

    def peaks(self, mol):
        return make_peaks(mol, self.pred, self.smap, self.min_r, self.rn == "R3")

    def cons(self, obs, pk, mol):
        if self.rn == "R1":
            return consistency_R1(obs, pk, self.T)
        if self.rn == "R2":
            return consistency_R2(obs, pk, self.T)
        return consistency_R3(obs, pk, self.T, mol, self.model)

    def cites(self):
        return [CITES[self.pn]] + CITES[self.rn]


def judge_one(cfg, rid, mol, shifts, method, observation):
    obs = distinct_peaks(shifts.values())
    pkX, x_ok = cfg.peaks(mol)
    cX = cfg.cons(obs, pkX, mol) if x_ok else None
    solvent_ok = method["solvent"] not in ("unknown", "1")
    base = {"method": method, "observation": observation, "method_id": METHOD_ID, "purpose": cfg.purpose,
            "condition": {}, "assumptions_unverified": list(UNVERIFIED_BASE)}
    records = [dict(base, alt_kind=None, candidate_role="true", criteria=cfg.cites(),
                    result=("일치" if cX["consistent"] else "불일치") if x_ok else "보류")]
    pairs = []
    for kind, A in alternatives(mol):
        p = {"kind": kind, "smiles": canon(A, iso=True)}
        value, cond = capability(METHOD_ID, kind)
        rec = dict(base, alt_kind=kind, candidate_role="alternative", criteria=cfg.cites())
        if value == "원리상 불가":
            status = "확인(기록 기준)" if solvent_ok else "미확인"
            rec["condition"] = {**(cond or {}), "status": status, "solvent": method["solvent"]}
            rec["criteria"] = [{"id": "CAP-1D13C-ENANT", "version": 2}]
            rec["assumptions_unverified"] = rec["assumptions_unverified"] + ["키랄 이동 시약 미사용"]
            verdict = "가를 수 없음(방법상 불가)" if status == "확인(기록 기준)" else "보류(조건 미확인)"
            p.update(eligible=None, cons=None, verdict=verdict, solvent_ok=solvent_ok,
                     why=["제안 대조군: " + ", ".join(separating_methods(kind))], expect=None, _pk=None)
        else:
            pkA, a_ok = cfg.peaks(A)
            cA = cfg.cons(obs, pkA, A) if a_ok else None
            if not (x_ok and a_ok):
                verdict = "보류"
                why = [w for w, f in (("참 구조 예측이 적용 범위 밖", not x_ok), ("대안 예측이 적용 범위 밖", not a_ok)) if f]
            elif not cX["consistent"]:
                verdict, why = "판정 불가", ["참 구조도 실측과 맞지 않음: " + cX["reason"]]
            elif not cA["consistent"]:
                verdict, why = "가름", [cA["reason"]]
            else:
                verdict, why = "가를 수 없음", ["제안 대조군: " + CONTROLS[kind]]
            expect = None
            if x_ok and a_ok:
                expect = not cfg.cons(distinct_peaks(t[0] for t in pkX), pkA, A)["consistent"]
            p.update(eligible=a_ok, cons=cA, verdict=verdict, why=why, expect=expect, _pk=[t[0] for t in pkA])
        rec["result"] = p["verdict"]
        records.append(rec)
        pairs.append(p)
    errs = [e for r in records for e in validate_judgment(r)]
    min_r = min(t[1] for t in cfg.pred.predict(mol).values())
    return {"id": rid, "smiles": canon(mol, iso=True), "solvent": method["solvent"], "eligible": x_ok, "min_r": min_r,
            "cons": cX, "pairs": pairs, "n_records": len(records), "record_errors": errs,
            "_obs": obs, "_pkX": [t[0] for t in pkX]}


def summarize(results):
    xs = [r for r in results if r["eligible"]]
    xc = sum(1 for r in xs if r["cons"]["consistent"])
    allp = [(r, p) for r in results for p in r["pairs"]]
    ne = [(r, p) for r, p in allp if p["kind"] != "거울상"]
    en = [(r, p) for r, p in allp if p["kind"] == "거울상"]
    dp = [(r, p) for r, p in ne if r["eligible"] and p["eligible"]]
    danger = [(r, p) for r, p in dp if p["cons"]["consistent"] and not r["cons"]["consistent"]]
    comp_dp = {r["id"] for r, p in dp}
    comp_danger = {r["id"] for r, p in danger}
    vc = {}
    for r, p in allp:
        d = vc.setdefault(p["kind"], {})
        d[p["verdict"]] = d.get(p["verdict"], 0) + 1
    n_sep = sum(1 for r, p in ne if p["verdict"] == "가름")
    n_ns = sum(1 for r, p in ne if p["verdict"] == "가를 수 없음")
    g3_ok = all(p["verdict"] == ("가를 수 없음(방법상 불가)" if p["solvent_ok"] else "보류(조건 미확인)") for r, p in en)
    agree = [(p["expect"], p["verdict"]) for r, p in dp if r["cons"]["consistent"]]
    agree_n = sum(1 for e, v in agree if (e and v == "가름") or ((not e) and v == "가를 수 없음"))
    byr = {}
    for r in xs:
        b = byr.setdefault(str(r["min_r"]), [0, 0])
        b[0] += r["cons"]["consistent"]
        b[1] += 1
    reasons = {}
    for r in xs:
        if not r["cons"]["consistent"]:
            reasons[r["cons"]["reason"]] = reasons.get(r["cons"]["reason"], 0) + 1
    return {
        "compounds": len(results),
        "Q1_X_eligible": len(xs), "Q1_X_consistent": xc, "Q1_rate": xc / len(xs) if xs else None,
        "Q1_lower95": cp_lower(xc, len(xs)), "X_inconsistent_reasons": reasons,
        "Q2_compounds_with_data_pairs": len(comp_dp), "Q2_danger_compounds": len(comp_danger),
        "Q2_rate": len(comp_danger) / len(comp_dp) if comp_dp else None,
        "Q2_upper95": cp_upper(len(comp_danger), len(comp_dp)),
        "danger_pairs": len(danger), "data_pairs": len(dp), "danger_pair_upper95": cp_upper(len(danger), len(dp)),
        "danger_cases": [{"id": r["id"], "kind": p["kind"], "alt": p["smiles"], "X_reason": r["cons"]["reason"]} for r, p in danger],
        "Q3_non_enantiomer_pairs": len(ne), "Q3_separated": n_sep, "Q3_not_separable": n_ns,
        "Q3_coverage": (n_sep + n_ns) / len(ne) if ne else None,
        "false_alt_exclusion": n_sep / (n_sep + n_ns) if n_sep + n_ns else None,
        "G3_enantiomer_pairs": len(en), "G3_ok": g3_ok,
        "G3_method_impossible": sum(1 for r, p in en if p["verdict"] == "가를 수 없음(방법상 불가)"),
        "G3_pending_condition": sum(1 for r, p in en if p["verdict"] == "보류(조건 미확인)"),
        "by_kind": vc, "X_consistency_by_min_r": byr,
        "expect_agree": agree_n, "expect_total": len(agree),
        "records": sum(r["n_records"] for r in results),
        "record_errors": [(r["id"], e) for r in results for e in r["record_errors"]],
    }


def plot(res, cfg, path):
    rows = [("observed (distinct peaks)", res["_obs"], None), ("X predicted", res["_pkX"], res["cons"])]
    for p in res["pairs"]:
        rows.append((f"{p['kind']}: {p['verdict']}".encode("ascii", "ignore").decode() or "alt", p["_pk"] or [], p["cons"]))
    fig, axes = plt.subplots(len(rows), 1, figsize=(8, 0.9 * len(rows) + 0.6), sharex=True)
    for k, (ax, (label, sh, c)) in enumerate(zip(axes, rows)):
        if k >= 2:
            pp = res["pairs"][k - 2]
            label = f"alt {k - 1} ({pp['smiles']}): {EN.get(pp['verdict'], 'n/a')}"
        ax.vlines(sh, 0, 1, color="black" if k == 0 else "tab:blue", lw=1.2)
        tag = label + (f"  n={len(sh)}" if sh else "")
        if c is not None:
            tag += f"  M={c['M']:.2f}" if c["M"] is not None else "  (peak count rule)"
            if c.get("merges"):
                tag += f"  merges={c['merges']} P={c['P']:.3g}"
        ax.set_yticks([])
        ax.text(0.01, 0.72, tag, transform=ax.transAxes, fontsize=7)
        ax.set_ylim(0, 1.3)
    axes[-1].set_xlim(230, -5)
    axes[-1].set_xlabel("13C chemical shift (ppm)")
    fig.suptitle(f"nmrshiftdb2 {res['id']}  config {cfg.c} ({cfg.pn}+{cfg.rn})  T={cfg.T:.2f}  (pilot 3)", fontsize=9)
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)


EN = {"가름": "separated", "가를 수 없음": "not separable", "가를 수 없음(방법상 불가)": "not separable (method)",
      "보류(조건 미확인)": "on hold (condition unverified)", "보류": "on hold", "판정 불가": "X does not fit"}


def strip(res):
    return [{k: v for k, v in r.items() if not k.startswith("_")} | {"pairs": [{k: v for k, v in p.items() if not k.startswith("_")} for p in r["pairs"]]} for r in res]


def main(pkl, outdir):
    d = pickle.load(open(pkl, "rb"))
    for sub in ("figures", "results"):
        os.makedirs(os.path.join(outdir, sub), exist_ok=True)
    cfgs = {c: Config(c, d) for c in CONFIGS}
    summ = {"build": {k: v for k, v in d["summary"].items() if k != "overlap_model"}, "test": {}, "regress": {}, "posthoc": {}}
    for c, cfg in cfgs.items():
        res = [judge_one(cfg, rid, mol, sh, m, o) for sk, rid, key, mol, sh, m, o in d["test"]]
        json.dump(strip(res), open(os.path.join(outdir, "results", f"test_c{c}.json"), "w"), ensure_ascii=False, indent=1)
        summ["test"][c] = summarize(res)
        reg = [judge_one(cfg, rid, mol, sh, m, o) for sk, rid, key, mol, sh, m, o in d["regress"]]
        json.dump(strip(reg), open(os.path.join(outdir, "results", f"regress_c{c}.json"), "w"), ensure_ascii=False, indent=1)
        rs = summarize(reg)
        rs["focus"] = {f"{r['id']} {p['smiles']}": p["verdict"] for r in reg if r["id"] in FOCUS for p in r["pairs"] if p["kind"] == "위치 이성질체"}
        summ["regress"][c] = {k: rs[k] for k in ("Q1_X_eligible", "Q1_X_consistent", "Q2_danger_compounds", "Q3_coverage", "focus", "record_errors")}
        ph = [judge_one(cfg, rid, mol, sh, m, o) for sk, rid, key, mol, sh, m, o in d["posthoc"]]
        summ["posthoc"][c] = {r["id"]: ("자격 밖" if not r["eligible"] else ("일치" if r["cons"]["consistent"] else r["cons"]["reason"])) for r in ph}
        if c in (2, 5):
            for r in reg + ph:
                if r["id"] in FOCUS or r["id"] in ("10016909", "10009031"):
                    plot(r, cfg, os.path.join(outdir, "figures", f"c{c}_{r['id']}.png"))
        print("구성", c, "완료", flush=True)
    json.dump(summ, open(os.path.join(outdir, "results", "summary.json"), "w"), ensure_ascii=False, indent=1)
    for c in CONFIGS:
        s = summ["test"][c]
        print(c, {k: s[k] for k in ("Q1_X_eligible", "Q1_X_consistent", "Q1_rate", "Q1_lower95", "Q2_compounds_with_data_pairs",
                                     "Q2_danger_compounds", "Q2_upper95", "Q3_coverage", "Q3_separated", "Q3_not_separable",
                                     "G3_ok", "G3_method_impossible", "G3_pending_condition", "expect_agree", "expect_total")},
              "기록", s["records"], "거부", len(s["record_errors"]))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

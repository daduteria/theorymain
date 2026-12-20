"""4차 판정: 구성 A–E × (개발 묶음 또는 새 시험 묶음), 2차 사후 15건, 기록 검증, 지표.

사용: python judge4.py <p4.pkl> <출력 디렉터리> --set dev|test
"""
import json
import os
import pickle
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "nmr_pilot3"))
from judge3 import summarize, plot, strip, METHOD_ID  # noqa: E402
from build3 import MIN_R, make_smap  # noqa: E402
from common4 import alternatives, canon, CONTROLS, distinct_peaks, consistency_R4  # noqa: E402
from build4 import CONFIGS, MAIN, peaks_for  # noqa: E402
from rules4 import capability, separating_methods, validate_judgment  # noqa: E402

PRED_CITE = {"P1": {"id": "PRED-P1", "version": 1}, "P2": {"id": "PRED-P2", "version": 1}}
DIA_CITE = {"dia3": {"id": "PEAKCOUNT", "version": 2}, "dia4": {"id": "PEAKCOUNT", "version": 3}}
OV_CITE = {"d": {"id": "OVERLAP", "version": 2}, "z": {"id": "OVERLAP", "version": 3}}
UNVERIFIED = ["겹침 사이 독립", "획득 방식(FT) 미확인"]


class Config:
    def __init__(self, c, d):
        self.c = c
        self.pn, self.dia, self.ov = CONFIGS[c]
        self.rn = f"{self.dia}/{self.ov}"
        self.pred = d["preds"][self.pn]
        self.smap = make_smap(d["errmaps"][self.pn])
        self.model = d["models"][c]
        self.T = d["T"][c]
        self.min_r = MIN_R[self.pn]
        self.purpose = "judgment" if c == MAIN else "comparison"

    def peaks(self, mol):
        pk, ok, why = peaks_for(self.dia, mol, self.pred, self.smap, self.min_r)
        return pk, ok, why

    def cons(self, obs, pk, mol):
        if self.ov == "z":
            return consistency_R4(obs, pk, self.T, mol, None, self.model)
        return consistency_R4(obs, pk, self.T, mol, self.model, None)

    def cites(self):
        return [PRED_CITE[self.pn], {"id": "MATCH-M", "version": 1}, DIA_CITE[self.dia], OV_CITE[self.ov]]


def judge_one(cfg, rid, mol, shifts, method, observation):
    obs = distinct_peaks(shifts.values())
    pkX, x_ok, whyX = cfg.peaks(mol)
    cX = cfg.cons(obs, pkX, mol) if x_ok else None
    solvent_ok = method["solvent"] not in ("unknown", "1")
    base = {"method": method, "observation": observation, "method_id": METHOD_ID, "purpose": cfg.purpose,
            "condition": {}, "assumptions_unverified": list(UNVERIFIED)}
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
            pkA, a_ok, _ = cfg.peaks(A)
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
            "split_reasons": whyX, "cons": cX, "pairs": pairs, "n_records": len(records), "record_errors": errs,
            "_obs": obs, "_pkX": [t[0] for t in pkX]}


KEYS = ("Q1_X_eligible", "Q1_X_consistent", "Q1_rate", "Q1_lower95", "Q2_compounds_with_data_pairs",
        "Q2_danger_compounds", "Q2_upper95", "Q3_coverage", "Q3_separated", "Q3_not_separable",
        "G3_ok", "G3_method_impossible", "G3_pending_condition", "expect_agree", "expect_total")


def main(pkl, outdir, which):
    d = pickle.load(open(pkl, "rb"))
    for sub in ("figures", "results"):
        os.makedirs(os.path.join(outdir, sub), exist_ok=True)
    summ = {"set": which, "build": {k: v for k, v in d["summary"].items() if k != "overlap_model"},
            "result": {}, "posthoc": {}}
    for c in CONFIGS:
        cfg = Config(c, d)
        res = [judge_one(cfg, rid, mol, sh, m, o) for sk, rid, key, mol, sh, m, o in d[which]]
        json.dump(strip(res), open(os.path.join(outdir, "results", f"{which}_{c}.json"), "w"), ensure_ascii=False, indent=1)
        s = summarize(res)
        s["split_reason_counts"] = {}
        for r in res:
            for w in r["split_reasons"]:
                s["split_reason_counts"][w] = s["split_reason_counts"].get(w, 0) + 1
        summ["result"][c] = s
        ph = [judge_one(cfg, rid, mol, sh, m, o) for sk, rid, key, mol, sh, m, o in d["posthoc"]]
        summ["posthoc"][c] = {r["id"]: ("자격 밖" if not r["eligible"] else ("일치" if r["cons"]["consistent"] else r["cons"]["reason"])) for r in ph}
        if which == "test" and c in ("A", MAIN):
            for r in res[:3]:
                plot(r, cfg, os.path.join(outdir, "figures", f"{which}_{c}_{r['id']}.png"))
        print(c, {k: s[k] for k in KEYS}, "기록", s["records"], "거부", len(s["record_errors"]), flush=True)
    json.dump(summ, open(os.path.join(outdir, "results", f"summary_{which}.json"), "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    a = sys.argv
    main(a[1], a[2], a[a.index("--set") + 1])

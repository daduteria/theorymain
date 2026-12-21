"""Track A 판정 (PREREG_A 2·4절). 구성: B0, A6, A7, A67, A0(음성 대조).
사용: python judge5.py <build5.pkl> <recs.pkl> <dev|test> <요약.json> [<화합물별 출력(저장소 밖)>] [--configs B0,A6,...]
확증 묶음(confirm)은 이 파일로 돌리지 않는다(confirm/ 아래 별도 실행 파일, 동결 뒤)."""
import hashlib
import json
import os
import pickle
import sys

from xcommon5 import load_recs, splits
from build3 import MIN_R, make_smap
from build4 import peaks_for
import judge4
import rules4
from judge3 import summarize
from arules5 import make_peaks5, consistency5

_here = os.path.dirname(os.path.abspath(__file__))
for c in json.load(open(os.path.join(_here, "criteria5.json"), encoding="utf-8"))["criteria"]:
    rules4.CRIT[(c["id"], c["version"])] = c          # 새 기준 등록(4차 파일은 바꾸지 않음)

CONFIGS = {  # 이름: (피크 규칙, A-6, alpha)
    "B0": ("dia4", False, 0.01), "A6": ("dia4", True, 0.01), "A7": ("dia5", False, 0.01),
    "A67": ("dia5", True, 0.01), "A0": ("dia4", False, 0.001)}


class Config5:
    def __init__(self, name, d):
        self.c = name
        self.rule, self.a6, self.alpha = CONFIGS[name]
        self.pred = d["pred"]
        self.smap = make_smap(d["em"])
        self.model = d["models"][self.rule]
        self.T = d["T"][self.rule]
        self.min_r = MIN_R["P2"]
        self.purpose = "judgment" if name != "A0" else "comparison"

    def peaks(self, mol):
        if self.rule == "dia5":
            return make_peaks5(mol, self.pred, self.smap, self.min_r)
        return peaks_for("dia4", mol, self.pred, self.smap, self.min_r)

    def cons(self, obs, pk, mol):
        return consistency5(obs, pk, self.T, mol, self.model, self.alpha, self.a6)

    def cites(self):
        return [{"id": "PRED-P2", "version": 1}, {"id": "MATCH-M", "version": 1},
                {"id": "PEAKCOUNT", "version": 4 if self.rule == "dia5" else 3},
                {"id": "OVERLAP", "version": 4 if self.a6 else 2}]


def run(d, rows, names):
    out = {}
    for name in names:
        cfg = Config5(name, d)
        rs = [judge4.judge_one(cfg, rid, mol, sh, me, ob) for rid, mol, sh, me, ob in rows]
        s = summarize(rs)
        a6 = [x for r in rs for x in [r["cons"]] + [p["cons"] for p in r["pairs"]] if x and "a6_structures" in x]
        out[name] = {
            "T": cfg.T, "Q1": [s["Q1_X_consistent"], s["Q1_X_eligible"], s["Q1_lower95"]],
            "risk": [s["Q2_danger_compounds"], s["Q2_compounds_with_data_pairs"], s["Q2_upper95"]],
            "coverage": [s["Q3_separated"], s["Q3_not_separable"], s["Q3_non_enantiomer_pairs"], s["Q3_coverage"]],
            "abstain_true": [sum(1 for r in rs if not r["eligible"]), len(rs)],
            "pair_verdicts": s.get("by_kind"), "reasons": s["X_inconsistent_reasons"],
            "record_errors": len(s["record_errors"]),
            "a6": {"searched": len(a6), "rescued": sum(1 for x in a6 if x["a6_rescued"]),
                   "limit": sum(1 for x in a6 if x["a6_limit"])},
            "danger_cases": s["danger_cases"],
            "pred_sha": hashlib.sha256(json.dumps([r["_pkX"] for r in rs]).encode()).hexdigest(),
            "compounds": {r["id"]: [r["eligible"], (r["cons"] or {}).get("consistent"), (r["cons"] or {}).get("reason"),
                                    [p["verdict"] for p in r["pairs"]]] for r in rs}}
        print(name, out[name]["Q1"], out[name]["risk"], out[name]["a6"], flush=True)
    return out


if __name__ == "__main__":
    a = sys.argv
    pkl, cache, which, outf = a[1:5]
    assert which in ("dev", "test"), "확증 묶음은 동결 뒤 confirm/ 실행 파일로만"
    names = a[a.index("--configs") + 1].split(",") if "--configs" in a else list(CONFIGS)
    comp_out = a[5] if len(a) > 5 and not a[5].startswith("--") else None
    d = pickle.load(open(pkl, "rb"))
    recs = load_recs(None, cache)
    S = splits(recs)
    rows = [(recs[i][0], recs[i][2], recs[i][3], recs[i][4], recs[i][5]) for _, i in S[which]]
    res = run(d, rows, names)
    if comp_out:
        json.dump({k: v["compounds"] for k, v in res.items()}, open(comp_out, "w"), ensure_ascii=False)
    summ = {"set": which, "seed": d["seed"], "n_train_carbons": d["n_train_carbons"],
            "configs": {k: {kk: vv for kk, vv in v.items() if kk != "compounds"} for k, v in res.items()}}
    json.dump(summ, open(outf, "w"), ensure_ascii=False, indent=1)

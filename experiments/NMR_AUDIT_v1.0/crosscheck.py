"""감사 문서 수치 교차 점검(읽기 전용). 결과 JSON에서 다시 계산한 값을 감사 문서·기존 문서의 문자열과 대조하고,
Clopper–Pearson 한계를 독립 재계산하고, 동결 코드 해시를 재계산한다. 아무 파일도 고치지 않는다(출력 JSON 두 개만 쓴다).
사용: python crosscheck.py   (scipy 필요. 출력: results/crosscheck_report.json, results/hash_manifest.json)"""
import glob
import hashlib
import json
import os
import re

from scipy.stats import beta

H = os.path.dirname(os.path.abspath(__file__))
E = os.path.normpath(os.path.join(H, ".."))
P5 = os.path.join(E, "nmr_pilot5")


def j(p):
    return json.load(open(os.path.join(E, p), encoding="utf-8"))


def doc(name):
    return open(os.path.join(H, name), encoding="utf-8").read()


def old(p):
    return open(os.path.join(E, p), encoding="utf-8").read()


SCI, SPEC, EQN, MEAS, VV, CORE, AUF = ("NMR_SCIENTIFIC_REPORT_v1.0.md", "NMR_TECHNICAL_SPECIFICATION_v1.0.md",
                                       "NMR_EQUATION_REGISTRY_v1.0.md", "NMR_MEASUREMENT_AND_UNCERTAINTY_v1.0.md",
                                       "NMR_VERIFICATION_AND_VALIDATION_v1.0.md", "NMR_TO_AITIA_CORE_REQUIREMENTS_v1.0.md",
                                       "AUDIT_FINDINGS_v1.0.md")
AUDIT_DOCS = [SCI, SPEC, EQN, MEAS, VV, CORE, AUF]


def lo(x, n):
    return beta.ppf(0.05, x, n - x + 1)


def up(x, n):
    return beta.ppf(0.95, x + 1, n - x)


def pct(v, d=2):
    return f"{100 * v:.{d}f}%"


def n_(v):
    return f"{v:,}"


conf = j("nmr_pilot5/confirm/results/confirm_summary.json")
pw = j("nmr_pilot5/confirm/results/power5.json")
ta = j("nmr_pilot5/results/trackA/trackA_summary.json")
seed = j("nmr_pilot5/confirm/results/seed_check.json")
syn = json.load(open(os.path.join(H, "results", "synthetic_fid_check.json"), encoding="utf-8"))
C = conf["CQ"]
c4b, c4m = C["CQ4"]["butina_0.4"], C["CQ4"]["murcko_sensitivity"]

facts = []   # (이름, 계산값 문자열, 문서 목록(감사), 기존 문서 목록)


def F(name, val, docs, olds=()):
    facts.append((name, val, docs, olds))


# 확증
F("CQ1 일치/자격", f"{n_(C['CQ1']['consistent'])}/{n_(C['CQ1']['eligible'])}", [SCI, VV])
F("CQ1 비율", pct(C["CQ1"]["rate"]), [SCI, VV], ["nmr_pilot5/confirm/RESULTS_CONFIRM.md"])
F("CQ1 하한", pct(C["CQ1"]["lower95"]), [SCI, VV], ["nmr_pilot5/confirm/RESULTS_CONFIRM.md"])
F("CQ2 위험/분모", f"{C['CQ2']['danger']}/{n_(C['CQ2']['denominator'])}", [SCI, VV, MEAS])
F("CQ2 상한", pct(C["CQ2"]["upper95"]), [SCI, VV, MEAS], ["nmr_pilot5/confirm/RESULTS_CONFIRM.md"])
F("CQ3 수행률", pct(C["CQ3"]["coverage"]), [SCI, VV], ["nmr_pilot5/confirm/RESULTS_CONFIRM.md"])
F("CQ3 가름", n_(C["CQ3"]["separated"]), [SCI, SPEC])
F("CQ3 가를 수 없음", n_(C["CQ3"]["not_separable"]), [SCI, SPEC])
F("CQ3 쌍", n_(C["CQ3"]["pairs"]), [SCI, EQN])
F("CQ4 Butina 군집", n_(c4b["clusters"]), [SCI])
F("CQ4 Butina 2.5백분위", pct(c4b["lo95_2.5pct"]), [SCI, VV], ["nmr_pilot5/confirm/RESULTS_CONFIRM.md"])
F("CQ4 Butina deff", f"{c4b['deff']:.2f}", [SCI, VV])
F("CQ4 Butina ICC", f"{c4b['icc']:.2f}", [SCI])
F("CQ4 Murcko 군집", str(c4m["clusters"]), [SCI])
F("CQ4 Murcko 최대", str(c4m["max_size"]), [SCI, EQN])
F("CQ4 Murcko 2.5백분위", pct(c4m["lo95_2.5pct"]), [SCI, VV])
F("CQ4 Murcko deff", f"{c4m['deff']:.2f}", [SCI, VV])
F("보류", str(conf["true_abstain"]), [SCI, SPEC])
ov = sum(v for k, v in conf["reasons"].items() if "우연 겹침" in k)
F("이유: 문턱 초과", str(conf["reasons"]["이동값 차이가 문턱보다 큼"]), [SCI])
F("이유: 겹침 합", str(ov), [SCI])
F("이유: 피크 초과", str(conf["reasons"]["실측 피크가 후보의 갈릴 수 있는 탄소보다 많음"]), [SCI])
s0, sn, sp = conf["peakcount_strata"]["0"], conf["peakcount_strata"]["<0"], conf["peakcount_strata"][">0"]
F("층 0", f"{n_(s0[0])}/{n_(s0[1])}", [SCI])
F("층 <0", f"{sn[0]}/{sn[1]}", [SCI])
F("유사도 ≥0.8 확증", f"{100 * conf['similarity_leak_descriptive']['confirm']['share_ge_0.8']:.1f}%", [SCI, AUF])
F("유사도 ≥0.8 4차", f"{100 * conf['similarity_leak_descriptive']['test4']['share_ge_0.8']:.1f}%", [SCI, AUF])
F("양성자화 가름", str(conf["by_kind"]["양성자화 상태"]["가름"]), [AUF])
F("호변 가름", str(conf["by_kind"]["호변이성체"]["가름"]), [AUF])
F("거울상 방법상 불가", str(conf["by_kind"]["거울상"]["가를 수 없음(방법상 불가)"]), [AUF, SPEC])
F("거울상 조건 미확인", str(conf["by_kind"]["거울상"]["보류(조건 미확인)"]), [SPEC])
F("위험 쌍", f"{conf['danger_pairs'][0]}/{n_(conf['danger_pairs'][1])}", [VV])
F("전체 기준 일치", pct(C["CQ1"]["consistent"] / conf["n"], 1), [SCI])
# 검정력
F("필요 n 일치", n_(pw["need_n_independent"]["agree_lb90_power80"]), [VV], ["nmr_pilot5/external/EXTERNAL_TRACKS.md"])
F("필요 n 위험", str(pw["need_n_independent"]["risk_ub5_power80"]), [VV], ["nmr_pilot5/external/EXTERNAL_TRACKS.md"])
F("내부 Butina 검정력", f"{pw['internal_confirm_3000'][1]['power_agree_lb90']:.3f}", [VV])
F("BMRB Butina 검정력", f"{pw['bmrb_237'][1]['power_agree_lb90']:.2f}", [VV], ["nmr_pilot5/external/EXTERNAL_TRACKS.md"])
# Track A
for st, cfg, d in (("dev", "A67", [SCI, VV]), ("test", "A67", [SCI, VV]), ("dev", "B0", [])):
    q = ta[st][cfg]["Q1"]
    F(f"{st} {cfg} Q1", f"{n_(q[0])}/{n_(q[1])}", d)
    F(f"{st} {cfg} 하한", pct(lo(q[0], q[1])), d, ["nmr_pilot5/RESULTS_A.md"])
F("test A67 위험", f"{ta['test']['A67']['risk'][0]}/{n_(ta['test']['A67']['risk'][1])}", [SCI, VV])
F("test A67 위험 상한", pct(up(*ta["test"]["A67"]["risk"][:2])), [SCI, VV], ["nmr_pilot5/RESULTS_A.md"])
F("dev A6 구제", str(ta["dev"]["A67"]["a6"]["rescued"]), [AUF])
F("test A6 구제", str(ta["test"]["A67"]["a6"]["rescued"]), [AUF])
F("T dia5", f"{ta['dev']['A67']['T']:.7f}", [EQN, SPEC])
F("학습 탄소", n_(ta["n_train_carbons"]), [EQN, SPEC])
F("시드 해시", seed["seeds"]["1"]["pred_peaks_T_errmap_sha256"][:8], [VV])
# 합성 FID
iso = syn["cases"]["isolated"]
F("합성 고립 최대 오차", f"{max(e['abs_err_ppm'] for e in iso['errors']):.4f}", [SCI, VV, AUF, MEAS, SPEC])
false = {}
for k, c in syn["cases"].items():
    truth = [e["true_ppm"] for e in c["errors"]]
    false[k] = sum(1 for d in c["detected"] if min(abs(d - t) for t in truth) > 0.1)
F("합성 거짓 피크 범위", f"{min(false.values())}–{max(false.values())}개", [SCI, VV, AUF, MEAS])
F("합성 고립 거짓 피크", f"거짓 피크 {false['isolated']}개", [SPEC, EQN])
# FID 오프셋 범위
offs = [json.load(open(p))["ref_offset_ppm"] for p in glob.glob(os.path.join(P5, "external/results/fid_probe/*.json"))]
F("FID 오프셋 범위", f"{min(offs):.2f}–{max(offs):.2f} ppm", [MEAS, SPEC, EQN])

checks = []
for name, val, docs, olds in facts:
    row = {"name": name, "computed": val, "audit_docs_missing": [d for d in docs if val not in doc(d)],
           "old_docs_missing": [o for o in olds if val.replace("%", "") not in old(o)]}
    row["ok"] = not row["audit_docs_missing"] and not row["old_docs_missing"]
    checks.append(row)

# Clopper–Pearson 독립 재계산
cp = {"CQ1_lower": [C["CQ1"]["lower95"], lo(C["CQ1"]["consistent"], C["CQ1"]["eligible"])],
      "CQ2_upper": [C["CQ2"]["upper95"], up(C["CQ2"]["danger"], C["CQ2"]["denominator"])]}
cp_ok = all(abs(a - b) < 1e-9 for a, b in cp.values())

# 동결 코드 해시
fz = j("nmr_pilot5/confirm/FREEZE.json")
freeze_bad = [k for k, v in fz["code_sha256"].items()
              if hashlib.sha256(open(os.path.join(P5, k), "rb").read()).hexdigest() != v]

# 알려진 문서 간 불일치(기존 문서, 고치지 않고 보고)
plan = old("nmr_pilot5/RESEARCH_PLAN.md")
known = {"RESEARCH_PLAN Butina deff 1.15 vs 1.05": ("설계 효과는 1.15" in plan) and ("설계 효과는 1.05" in plan),
         "RESEARCH_PLAN Murcko deff 17 (코드 없음)": "설계 효과 17" in plan,
         "EXTERNAL_RESEARCH_REPORT 0.015 요약에 G6P 없음": ("0.015 ppm" in old("nmr_pilot5/external/EXTERNAL_RESEARCH_REPORT.md"))
         and ("G6P" not in old("nmr_pilot5/external/EXTERNAL_RESEARCH_REPORT.md").split("\n")[10])}

# 해시 목록
paths = sorted(set(glob.glob(os.path.join(E, "nmr_pilot*/results/**/*.json"), recursive=True)
                   + glob.glob(os.path.join(P5, "confirm/results/*.json")) + [os.path.join(P5, "confirm/FREEZE.json")]
                   + glob.glob(os.path.join(P5, "external/results/**/*.json"), recursive=True)
                   + glob.glob(os.path.join(H, "results/synthetic_fid_check.json"))))
manifest = {os.path.relpath(p, os.path.join(E, "..")): hashlib.sha256(open(p, "rb").read()).hexdigest() for p in paths
            if os.path.getsize(p) < 200_000_000}
json.dump(manifest, open(os.path.join(H, "results", "hash_manifest.json"), "w"), ensure_ascii=False, indent=1)

rep = {"n_checks": len(checks), "n_ok": sum(c["ok"] for c in checks), "failures": [c for c in checks if not c["ok"]],
       "checks": checks, "clopper_pearson": {k: {"json": a, "recomputed": b} for k, (a, b) in cp.items()},
       "clopper_pearson_ok": cp_ok, "freeze_code_mismatch": freeze_bad, "known_old_doc_inconsistencies": known,
       "n_manifest": len(manifest)}
json.dump(rep, open(os.path.join(H, "results", "crosscheck_report.json"), "w"), ensure_ascii=False, indent=1)
print(json.dumps({k: rep[k] for k in ("n_checks", "n_ok", "failures", "clopper_pearson_ok", "freeze_code_mismatch",
                                      "known_old_doc_inconsistencies", "n_manifest")}, ensure_ascii=False, indent=1))

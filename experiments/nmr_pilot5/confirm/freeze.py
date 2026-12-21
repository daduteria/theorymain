"""동결 기록 FREEZE.json을 만든다. 사용: python freeze.py <build5.pkl>"""
import hashlib
import json
import os
import sys

h = lambda p: hashlib.sha256(open(p, "rb").read()).hexdigest()
here = os.path.dirname(os.path.abspath(__file__))
base = os.path.join(here, "..")
own = ["arules5.py", "build5.py", "judge5.py", "criteria5.json", "xcommon5.py", "test_a5.py",
       "confirm/run_confirm.py", "confirm/seed_check.py"]
deps = ["../nmr_pilot4/common4.py", "../nmr_pilot4/judge4.py", "../nmr_pilot4/build4.py", "../nmr_pilot4/rules4.py",
        "../nmr_pilot4/criteria.json", "../nmr_pilot4/method_capability.json", "../nmr_pilot3/judge3.py",
        "../nmr_pilot3/build3.py", "../nmr_pilot3/common3.py", "../nmr_pilot3/predictor2.py",
        "../nmr_pilot2/common2.py", "../nmr_pilot/common.py"]
out = {"frozen": "2026-12-21", "config": "A67",
       "config_detail": {"predictor": "G1 (early_stopping=False, 예약 제외 학습, random_state 20261221)", "peaks": "dia5 (PEAKCOUNT v4)",
                         "overlap": "OVERLAP v4 (A-6, 모형은 v2 |d| 구간)", "alpha": 0.01, "T": "보정 묶음 M 95백분위 (dia5)"},
       "criteria": {"CQ1": "일치 단측 95% 하한 ≥ 0.90", "CQ2": "위험 단측 95% 상한 ≤ 0.05", "CQ3": "수행률 ≥ 0.10",
                    "CQ4": "Butina 0.4 군집 재표집 2.5백분위 (보고만, < 0.90이면 '골격 상관 아래 미확립')",
                    "CQ5": "시드 5개 (보고만, 하나라도 CQ1·CQ2 미달이면 '시드 민감 통과')"},
       "build5_pkl_sha256": h(sys.argv[1]),
       "confirm_ids_sha256": "389dc0264615edb1a6e610bc4f5f8eeddf299360e19f021a3a71c44253d26ece",
       "code_sha256": {f: h(os.path.join(base, f)) for f in own + deps}}
json.dump(out, open(os.path.join(here, "FREEZE.json"), "w"), ensure_ascii=False, indent=1)
print(json.dumps(out, ensure_ascii=False, indent=1)[:600])

"""NMR 4차 실제 판정 기록 전체를 JSONL 로 뽑는다 (검증용, 실험 코드는 고치지 않는다).

judge4.judge_one 은 기록을 만든 뒤 validate_judgment(r) 를 기록마다 부른다. 그 이름만 이 프로세스 안에서
감싸 기록을 받아 적는다. 판정 로직·결과는 그대로다(감싼 함수는 원래 함수의 반환값을 그대로 돌려준다).

사용: python -B engine/verify/nmr_dump_records.py <p4.pkl> <출력.jsonl> [--sets dev,test,posthoc]
"""
import json
import os
import pickle
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
P4 = os.path.join(HERE, "..", "..", "experiments", "nmr_pilot4")
sys.path.insert(0, P4)
import judge4  # noqa: E402

pkl, out = sys.argv[1], sys.argv[2]
sets = sys.argv[sys.argv.index("--sets") + 1].split(",") if "--sets" in sys.argv else ["dev", "test", "posthoc"]
orig = judge4.validate_judgment
buf = []


def capture(rec):
    errs = orig(rec)
    buf.append((rec, errs))
    return errs


judge4.validate_judgment = capture
d = pickle.load(open(pkl, "rb"))
n = 0
py_rejects = 0
with open(out, "w", encoding="utf-8") as f:
    for c in judge4.CONFIGS:
        cfg = judge4.Config(c, d)
        for which in sets:
            for sk, rid, key, mol, sh, m, o in d[which]:
                buf.clear()
                judge4.judge_one(cfg, rid, mol, sh, m, o)
                for rec, errs in buf:
                    f.write(json.dumps({"config": c, "set": which, "id": rid, "py_errors": errs, "record": rec}, ensure_ascii=False, sort_keys=True) + "\n")
                    n += 1
                    py_rejects += bool(errs)
        print(c, "누적 기록", n, flush=True)
print(json.dumps({"records": n, "py_rejected": py_rejects, "sets": sets}, ensure_ascii=False))

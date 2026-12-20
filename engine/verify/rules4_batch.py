"""rules4.validate_judgment 를 JSONL 기록 묶음에 돌린다 (Node 재구현과의 대조용, 실험 코드는 고치지 않는다).
사용: python rules4_batch.py < 기록.jsonl > 오류.jsonl   (각 줄: 기록 객체 → 오류 목록)"""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "experiments", "nmr_pilot4"))
from rules4 import validate_judgment  # noqa: E402

for line in sys.stdin:
    if line.strip():
        print(json.dumps(validate_judgment(json.loads(line)), ensure_ascii=False))

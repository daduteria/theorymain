"""거부 사례는 기대한 규칙으로 거부되고, 수락 사례는 통과하는지 확인한다."""
import glob
import json
import os
import sys
from rules3 import validate_judgment

here = os.path.dirname(os.path.abspath(__file__))
fail = 0
for p in sorted(glob.glob(os.path.join(here, "fixtures", "reject", "*.json"))):
    rec = json.load(open(p, encoding="utf-8"))
    errs = validate_judgment(rec)
    ok = any(e.startswith(rec["_expect"]) for e in errs)
    print(("거부 OK  " if ok else "거부 실패"), os.path.basename(p), errs)
    fail += not ok
for p in sorted(glob.glob(os.path.join(here, "fixtures", "accept", "*.json"))):
    errs = validate_judgment(json.load(open(p, encoding="utf-8")))
    print(("수락 OK  " if not errs else "수락 실패"), os.path.basename(p), errs)
    fail += bool(errs)
print("실패", fail)
sys.exit(1 if fail else 0)

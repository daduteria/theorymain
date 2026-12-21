"""재현 실행 요약과 저장소의 동결 확증 요약을 전 필드로 비교한다. 다르면 종료 코드 1.
사용: python compare_summary.py <재현 요약 json> <동결 요약 json>"""
import json
import sys


def flat(d, p=""):
    o = {}
    if isinstance(d, dict):
        for k, v in d.items():
            o.update(flat(v, p + "/" + str(k)))
    elif isinstance(d, list):
        for i, v in enumerate(d):
            o.update(flat(v, p + "/" + str(i)))
    else:
        o[p] = d
    return o


a, b = flat(json.load(open(sys.argv[1]))), flat(json.load(open(sys.argv[2])))
diff = sorted(k for k in set(a) | set(b) if a.get(k) != b.get(k))
print(f"필드 {len(a)} / {len(b)}, 다른 필드 {len(diff)}")
for k in diff[:50]:
    print(k, a.get(k), b.get(k))
sys.exit(1 if diff else 0)

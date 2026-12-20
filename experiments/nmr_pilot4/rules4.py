"""판정 기록 검증 규칙 (3차 사전등록 5절). R-A·R-B·R-C는 2차와 같고 R-D·R-E를 더했다. 거부 사례: fixtures/reject/"""
import json
import os

_here = os.path.dirname(os.path.abspath(__file__))
_CAP = json.load(open(os.path.join(_here, "method_capability.json"), encoding="utf-8"))
CAP = {(c["method"], c["alt"]): c for c in _CAP["capability"]}
_CRIT = json.load(open(os.path.join(_here, "criteria.json"), encoding="utf-8"))["criteria"]
CRIT = {(c["id"], c["version"]): c for c in _CRIT}


def capability(method_id, alt_kind):
    c = CAP.get((method_id, alt_kind))
    return (c["value"], c.get("condition")) if c else ("미등록", None)


def separating_methods(alt_kind):
    return [m for (m, a), c in CAP.items() if a == alt_kind and c["value"] == "가름"]


def validate_judgment(rec):
    errs = []
    method, obs = rec.get("method", {}), rec.get("observation", {})
    value, cond = capability(rec.get("method_id"), rec.get("alt_kind"))
    for k in ("nucleus", "dimensionality"):                                    # R-B
        if k not in method:
            errs.append(f"R-B: method.{k} 없음")
    if rec.get("result") == "가름" and value == "원리상 불가":                  # R-A
        errs.append(f"R-A: {rec.get('method_id')}는 {rec.get('alt_kind')}을(를) 원리상 가를 수 없음")
    if obs.get("assignment_used") and rec.get("candidate_role") == "alternative":  # R-C
        errs.append("R-C: 정답 구조를 전제한 배정 데이터를 대안 판별에 씀")
    if rec.get("result") == "가를 수 없음(방법상 불가)":                       # R-D
        if value != "원리상 불가":
            errs.append("R-D: 능력 표에 원리상 불가로 등록되지 않은 칸")
        elif cond and rec.get("condition", {}).get("status") != "확인(기록 기준)":
            errs.append(f"R-D: 조건 {cond}이 확인되지 않았는데 방법상 불가로 판정")
    cites = rec.get("criteria")                                               # R-E
    if not cites:
        errs.append("R-E: 인용한 기준 없음")
    for c in cites or []:
        reg = CRIT.get((c.get("id"), c.get("version")))
        if reg is None:
            errs.append(f"R-E: 등록부에 없는 기준 {c}")
        elif reg["state"] == "RETIRED" and rec.get("purpose") == "judgment":
            errs.append(f"R-E: 폐기된 기준 {c['id']} v{c['version']}을 판정에 씀")
    return errs

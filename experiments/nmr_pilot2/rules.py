"""판정 기록 검증 규칙 (사전등록 5절). 거부 사례: fixtures/reject/"""
import json
import os

_CAP = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "method_capability.json"), encoding="utf-8"))
CAP = {(c["method"], c["alt"]): c for c in _CAP["capability"]}


def capability(method_id, alt_kind):
    c = CAP.get((method_id, alt_kind))
    return c["value"] if c else "미등록"


def separating_methods(alt_kind):
    """그 대안 종류를 '가름'으로 등록한 방법들 (대조군 제안)"""
    return [m for (m, a), c in CAP.items() if a == alt_kind and c["value"] == "가름"]


def validate_judgment(rec):
    """거부 이유 목록. 비어 있으면 통과."""
    errs = []
    method = rec.get("method", {})
    obs = rec.get("observation", {})
    # R-B: 방법 기록의 필수 칸
    for k in ("nucleus", "dimensionality"):
        if k not in method:
            errs.append(f"R-B: method.{k} 없음")
    # R-A: 원리상 불가인 방법으로 가름
    if rec.get("result") == "가름" and capability(rec.get("method_id"), rec.get("alt_kind")) == "원리상 불가":
        errs.append(f"R-A: {rec.get('method_id')}는 {rec.get('alt_kind')}을(를) 원리상 가를 수 없음")
    # R-C: 배정 데이터(정답 전제)로 대안 판별
    if obs.get("assignment_used") and rec.get("candidate_role") == "alternative":
        errs.append("R-C: 정답 구조를 전제한 배정 데이터를 대안 판별에 씀")
    return errs

#!/usr/bin/env python3
"""주장 원장 검사기.

ledger/{claims,terms,refs}.yaml 의 연결이 끊긴 곳을 찾는다.
규칙 정의는 ledger/SCHEMA.md.

사용법:
    python3 tools/validate.py            # 검사
    python3 tools/validate.py --quiet    # error만
종료코드: error가 하나라도 있으면 1.
"""

import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
LEDGER = ROOT / "ledger"
THEORY = ROOT / "theory"

CLAIM_ID = re.compile(r"^CLM-\d{4}$")
TERM_ID = re.compile(r"^(D\d{2}|T\d{2})$")
REF_ID = re.compile(r"^R\d{2,3}$")

VALID_TAGS = {"DEF", "OBS", "THEORY", "HYP", "ANALOGY", "OPEN", "LIMIT"}
VALID_STATUS = {
    "untested",
    "evidence-insufficient",
    "indistinguishable",
    "conditionally-supported",
    "weakened",
    "out-of-scope",
    "retired",
}
# status가 이 집합에 들면 근거 문헌이 전부 verified여야 한다.
REQUIRES_VERIFIED = {"conditionally-supported"}

# 산문 문서의 영구 ID 형식
SOURCE_ID = re.compile(
    r"^(P\d{2}|D\d{2}|IH\d{2}|H\d{2}|MEM\d{2}|CPL\d{2}|OP\d{2}|LC\d{2}"
    r"|BR\d{2}|B\d{2}|M\d{2}|DCS\d{2}|E\d{2}|S\d{2}|Q\d{2}|VP\d{2}|VC\d{2})$"
)


class Report:
    def __init__(self):
        self.errors = []
        self.warns = []

    def error(self, where, rule, msg):
        self.errors.append((where, rule, msg))

    def warn(self, where, rule, msg):
        self.warns.append((where, rule, msg))


def load(name):
    path = LEDGER / name
    if not path.exists():
        print(f"없는 파일: {path}", file=sys.stderr)
        sys.exit(2)
    with open(path, encoding="utf-8") as fh:
        return yaml.safe_load(fh) or {}


def theory_source_ids():
    """산문 문서에 실제로 등장하는 영구 ID를 모은다 (규칙 12용)."""
    found = set()
    pat = re.compile(
        r"\b(P\d{2}|D\d{2}|IH\d{2}|H\d{2}|MEM\d{2}|CPL\d{2}|OP\d{2}|LC\d{2}"
        r"|BR\d{2}|B\d{2}|M\d{2}|DCS\d{2}|E\d{2}|S\d{2}|Q\d{2}|VP\d{2}|VC\d{2})\b"
    )
    for md in THEORY.glob("*.md"):
        found.update(pat.findall(md.read_text(encoding="utf-8")))
    return found


def cycle_path(graph):
    """premises 그래프의 순환을 하나 찾아 반환. 없으면 None."""
    WHITE, GREY, BLACK = 0, 1, 2
    color = {n: WHITE for n in graph}
    stack = []

    def visit(node):
        color[node] = GREY
        stack.append(node)
        for nxt in graph.get(node, []):
            if nxt not in color:
                continue
            if color[nxt] == GREY:
                return stack[stack.index(nxt):] + [nxt]
            if color[nxt] == WHITE:
                found = visit(nxt)
                if found:
                    return found
        stack.pop()
        color[node] = BLACK
        return None

    for node in graph:
        if color[node] == WHITE:
            found = visit(node)
            if found:
                return found
    return None


def check(rep):
    claims = load("claims.yaml").get("claims") or {}
    terms = load("terms.yaml").get("terms") or {}
    refs = load("refs.yaml").get("refs") or {}
    prose_ids = theory_source_ids()

    # ── 용어·문헌 원장 자체의 ID 형식 (규칙 1) ──
    for tid in terms:
        if not TERM_ID.match(str(tid)):
            rep.error(f"terms/{tid}", 1, "용어 ID 형식이 Dnn 또는 Tnn이 아니다")
    for rid in refs:
        if not REF_ID.match(str(rid)):
            rep.error(f"refs/{rid}", 1, "문헌 ID 형식이 Rnn(n)이 아니다")

    graph = {}
    depended_on = set()

    for cid, c in claims.items():
        at = f"claims/{cid}"
        if not isinstance(c, dict):
            rep.error(at, 1, "레코드가 매핑이 아니다")
            continue

        # ── 규칙 1: ID 형식 ──
        if not CLAIM_ID.match(str(cid)):
            rep.error(at, 1, "주장 ID 형식이 CLM-####가 아니다")

        text = (c.get("text") or "").strip()
        if not text:
            rep.error(at, 1, "text가 비었다")

        tags = c.get("tag") or []
        if isinstance(tags, str):
            tags = [tags]
        if not tags:
            rep.error(at, 1, "tag가 비었다")
        for t in tags:
            if t not in VALID_TAGS:
                rep.error(at, 1, f"알 수 없는 태그: {t}")

        status = c.get("status")
        if status not in VALID_STATUS:
            rep.error(at, 1, f"알 수 없는 status: {status!r}")

        # ── 규칙 2: 참조 해소 ──
        claim_terms = c.get("terms") or []
        for tid in claim_terms:
            if tid not in terms:
                rep.error(at, 2, f"terms가 없는 용어를 가리킨다: {tid}")

        premises = c.get("premises") or []
        for pid in premises:
            if pid not in claims:
                rep.error(at, 2, f"premises가 없는 명제를 가리킨다: {pid}")
            else:
                depended_on.add(pid)
        graph[cid] = [p for p in premises if p in claims]

        evidence = c.get("evidence") or []
        ev_refs = []
        for i, ev in enumerate(evidence):
            if not isinstance(ev, dict):
                rep.error(at, 2, f"evidence[{i}]가 매핑이 아니다")
                continue
            ref = ev.get("ref")
            if ref not in refs:
                rep.error(at, 2, f"evidence[{i}]가 없는 문헌을 가리킨다: {ref}")
            else:
                ev_refs.append(ref)
            if not (ev.get("shows") or "").strip():
                rep.error(at, 2, f"evidence[{i}]에 shows가 없다")
            if not (ev.get("does_not_show") or "").strip():
                rep.error(
                    at, 2,
                    f"evidence[{i}]에 does_not_show가 없다 (과잉주장 차단에 필수)"
                )

        # ── 규칙 4: HYP에는 falsifier 필수 ──
        falsifier = (c.get("falsifier") or "")
        if "HYP" in tags and not str(falsifier).strip():
            rep.error(
                at, 4,
                "tag가 HYP인데 falsifier가 없다. "
                "반증 조건을 쓸 수 없으면 OPEN으로 두어야 한다"
            )

        # ── 규칙 5: OBS/THEORY에는 근거 필수 ──
        if ({"OBS", "THEORY"} & set(tags)) and not evidence:
            rep.error(at, 5, f"tag가 {sorted({'OBS','THEORY'} & set(tags))}인데 evidence가 비었다")

        # ── 규칙 6: 한 명제에 두 주장 ──
        if " 그리고 " in text or ";" in text:
            rep.warn(at, 6, "text가 두 명제로 보인다 (' 그리고 ' 또는 ';')")

        # ── 규칙 7: 미검증 근거로 status 상향 금지 ──
        if status in REQUIRES_VERIFIED:
            unverified = [r for r in ev_refs if not refs[r].get("verified")]
            if unverified:
                rep.error(
                    at, 7,
                    f"status가 {status}인데 근거 {unverified}가 refs.yaml에서 "
                    "verified:false다. 원문 확인 전에는 올릴 수 없다"
                )
            if not ev_refs:
                rep.error(at, 7, f"status가 {status}인데 근거 문헌이 없다")

        # ── 규칙 8: OBS에는 대상 종 명시 ──
        scope = c.get("scope") or {}
        if "OBS" in tags and not str(scope.get("organism") or "").strip():
            rep.error(at, 8, "tag가 OBS인데 scope.organism이 비었다")

        # ── 규칙 9: ANALOGY에는 상동성 부인 ──
        if "ANALOGY" in tags:
            blob = f"{text} {c.get('notes') or ''}"
            if "상동" not in blob:
                rep.error(
                    at, 9,
                    "tag가 ANALOGY인데 상동성 부인 문구가 없다 "
                    "(text 또는 notes에 '상동' 관련 서술 필요)"
                )

        # ── 규칙 11: 선언되지 않은 용어 사용 ──
        for tid, tinfo in terms.items():
            word = (tinfo or {}).get("term")
            if not word:
                continue
            if word in text and tid not in claim_terms:
                rep.warn(
                    at, 11,
                    f"text에 '{word}'를 쓰면서 terms에 {tid}를 선언하지 않았다"
                )

        # ── 규칙 12: source가 산문에 실재하는가 ──
        src = c.get("source")
        if src is not None:
            if not SOURCE_ID.match(str(src)):
                rep.warn(at, 12, f"source ID 형식이 아니다: {src}")
            elif src not in prose_ids:
                rep.warn(at, 12, f"source {src}를 theory/*.md에서 찾을 수 없다")

        if not str(c.get("anchor") or "").strip():
            rep.warn(at, 12, "anchor가 비었다 (산문 위치 추적 불가)")

    # ── 규칙 3: 순환 ──
    cyc = cycle_path(graph)
    if cyc:
        rep.error("claims", 3, "premises 그래프에 순환: " + " -> ".join(cyc))

    # ── 규칙 10: 고아 ──
    for cid, c in claims.items():
        if not isinstance(c, dict):
            continue
        if not (c.get("premises") or []) and cid not in depended_on:
            rep.warn(cid, 10, "전제도 없고 아무도 전제로 쓰지 않는다 (고아 명제)")

    return claims, terms, refs


def main():
    quiet = "--quiet" in sys.argv
    rep = Report()
    claims, terms, refs = check(rep)

    if rep.errors:
        print(f"\x1b[31mERROR {len(rep.errors)}\x1b[0m")
        for where, rule, msg in rep.errors:
            print(f"  [규칙{rule:>2}] {where}: {msg}")
    if rep.warns and not quiet:
        print(f"\x1b[33mWARN {len(rep.warns)}\x1b[0m")
        for where, rule, msg in rep.warns:
            print(f"  [규칙{rule:>2}] {where}: {msg}")

    print()
    print(f"명제 {len(claims)} · 용어 {len(terms)} · 문헌 {len(refs)}")
    verified = sum(1 for r in refs.values() if (r or {}).get("verified"))
    print(f"원문 확인된 문헌: {verified}/{len(refs)}")
    print(f"error {len(rep.errors)} · warn {len(rep.warns)}")

    return 1 if rep.errors else 0


if __name__ == "__main__":
    sys.exit(main())

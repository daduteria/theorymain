#!/usr/bin/env python3
"""주장 원장 커버리지 리포트.

무엇이 얼마나 근거에 닿아 있는지, 어디가 비었는지 본다.
    python3 tools/report.py
    python3 tools/report.py --md > review/coverage.md
"""

import sys
from collections import Counter, defaultdict
from pathlib import Path

import yaml

LEDGER = Path(__file__).resolve().parent.parent / "ledger"


def load(name):
    with open(LEDGER / name, encoding="utf-8") as fh:
        return yaml.safe_load(fh) or {}


def tags_of(c):
    t = c.get("tag") or []
    return [t] if isinstance(t, str) else t


def main():
    md = "--md" in sys.argv
    claims = load("claims.yaml").get("claims") or {}
    terms = load("terms.yaml").get("terms") or {}
    refs = load("refs.yaml").get("refs") or {}

    tag_count = Counter(t for c in claims.values() for t in tags_of(c))
    status_count = Counter(c.get("status") for c in claims.values())
    source_count = Counter(c.get("source") for c in claims.values() if c.get("source"))

    cited = Counter()
    for c in claims.values():
        for ev in c.get("evidence") or []:
            if ev.get("ref"):
                cited[ev["ref"]] += 1

    verified = {r for r, v in refs.items() if (v or {}).get("verified")}
    no_evidence = [k for k, c in claims.items() if not (c.get("evidence") or [])]
    hyp_no_fals = [
        k for k, c in claims.items()
        if "HYP" in tags_of(c) and not str(c.get("falsifier") or "").strip()
    ]
    blocked = [k for k, c in claims.items() if c.get("status_blocked_by")]

    # 의존도: 누가 가장 많이 전제로 쓰이는가
    depended = Counter()
    for c in claims.values():
        for p in c.get("premises") or []:
            depended[p] += 1

    # 전제 깊이
    depth_cache = {}

    def depth(cid, seen=()):
        if cid in depth_cache:
            return depth_cache[cid]
        if cid in seen:
            return 0
        prem = (claims.get(cid) or {}).get("premises") or []
        d = 0 if not prem else 1 + max(depth(p, seen + (cid,)) for p in prem)
        depth_cache[cid] = d
        return d

    deepest = sorted(claims, key=depth, reverse=True)[:5]

    e = print
    if md:
        e("# 원장 커버리지\n")

    def section(title):
        e(f"\n## {title}\n" if md else f"\n── {title} " + "─" * (40 - len(title)))

    def row(k, v):
        e(f"| {k} | {v} |" if md else f"  {k:<34} {v}")

    def head(a, b):
        if md:
            e(f"| {a} | {b} |")
            e("|---|---|")

    section("규모")
    head("항목", "값")
    row("명제", len(claims))
    row("용어", len(terms))
    row("문헌", len(refs))
    row("문헌 중 원문 확인", f"{len(verified)}/{len(refs)}")
    row("인용된 문헌", f"{len(cited)}/{len(refs)}")
    row("산문 ID 중 원장에 올린 것", len(source_count))

    section("태그 분포")
    head("태그", "명제 수")
    for t, n in tag_count.most_common():
        row(t, n)

    section("검증 상태")
    head("status", "명제 수")
    for s, n in status_count.most_common():
        row(s or "(없음)", n)

    section("가장 많이 전제로 쓰이는 명제")
    head("명제", "피인용")
    for cid, n in depended.most_common(5):
        txt = (claims[cid].get("text") or "")[:46]
        row(f"{cid} {txt}…", n)

    section("전제 사슬이 가장 긴 명제")
    head("명제", "깊이")
    for cid in deepest:
        row(f"{cid} {(claims[cid].get('text') or '')[:46]}…", depth(cid))

    section("비어 있는 곳")
    head("항목", "값")
    row("근거 문헌이 없는 명제", f"{len(no_evidence)} — {', '.join(no_evidence[:8])}")
    row("falsifier 없는 HYP", len(hyp_no_fals) or "0 (규칙4가 강제)")
    row("원문 확인 대기로 status 보류", f"{len(blocked)} — {', '.join(blocked)}")

    if not md:
        e()
        e("  근거 문헌이 없는 명제 중 LIMIT/OPEN 태그는 정상이다.")
        e("  HYP인데 evidence가 비어 있으면 아직 시험 전이라는 뜻이고, 그것이 정확한 상태다.")

    return 0


if __name__ == "__main__":
    sys.exit(main())

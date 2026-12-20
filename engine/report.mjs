// 판정 보고서 · 변경 영향 · 과거 시점 (WP4). 원장(ledger.mjs)이 재생한 상태 위에서 계산만 한다. 외부 의존성 0.
//
// K0 는 매번 전량 재계산한다 (WP4 설계 단순화). 국소 갱신은 하지 않는다.
// 그래서 원장 안에서는 '미평가 영역'이 생기지 않는다. 원장 밖 의존은 알 수 없다 — 보고서마다 고정 문장으로 밝힌다.

import { evaluate, support, ceiling, reviewQueue, independent, LAYERS } from './justify.mjs';

export const LIMITS = [
  '이 보고서는 원장에 기록된 사람의 판정을 규칙대로 조합한 결과다. 주장이 참인지 판정하지 않고, 규제 인증이 아니다.',
  '원장 밖 의존(기록되지 않은 전제·관계)은 알 수 없다. 그런 의존이 있으면 이 보고서는 그 영향을 보이지 않는다.',
];

// ── 과거 시점 ─────────────────────────────────────────────────────
// spec: 'last' | 'last-N' | 숫자(seq) | ISO 시각. 반환: 포함할 사건 수.
export function cutOf(events, spec) {
  const n = events.length;
  const s = String(spec ?? 'last');
  if (s === 'last') return n;
  let m = s.match(/^last-(\d+)$/);
  if (m) return Math.max(0, n - Number(m[1]));
  if (/^\d+$/.test(s)) return Math.min(n, Number(s));
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return events.filter((e) => String(e.at) <= s).length;
  throw new Error(`시점을 읽을 수 없다: ${spec} (last | last-N | seq | ISO 시각)`);
}

// 모든 명제의 상태 한 장 — 영향 비교와 과거 보기에 쓴다.
export function snapshot(state, ev = evaluate(state)) {
  const claims = {};
  for (const id of [...state.claims.keys()].sort()) {
    const st = ev.status.get(id);
    const ps = ev.livePaths.filter((p) => p.target === id);
    claims[id] = {
      status: st.value, overridden: st.overridden,
      ceiling: state.claims.get(id).layer ? ceiling(state, id, ev).ceiling : null,
      paths: Object.fromEntries(ps.map((p) => [p.id, ev.pathVal.get(p.id)])),
    };
  }
  const paths = {};
  for (const [id, p] of [...state.paths].sort()) paths[id] = { target: p.target, retired: p.retired, value: p.retired ? '철회' : ev.pathVal.get(id) ?? '아니오' };
  return { claims, paths };
}

// ── 영향 ──────────────────────────────────────────────────────────
// before·after: 상태. trigger: 들어온 사건(들) 설명.
export function impact(before, after, helpers, trigger = []) {
  const evA = evaluate(after);
  const A = snapshot(before), B = snapshot(after, evA);
  const changed = [], blocked = [], surviving = [], pendingWhy = [], ceilings = [], overrides = [];
  for (const id of Object.keys(B.claims)) {
    const a = A.claims[id], b = B.claims[id];
    if (!a) continue;   // 새로 생긴 명제는 영향이 아니다
    if (a.status !== b.status || String(a.overridden) !== String(b.overridden))
      changed.push({ claim: id, before: a.status, after: b.status, overridden: b.overridden });
    if (a.ceiling !== b.ceiling) ceilings.push({ claim: id, before: a.ceiling, after: b.ceiling });
    if (b.overridden && String(a.overridden) !== String(b.overridden)) overrides.push({ claim: id, by: b.overridden });
    if (b.status === '보류' && a.status !== '보류') {
      const sup = support(after, id, evA);
      pendingWhy.push({ claim: id, reasons: sup.reasons.filter((r) => r.value === '보류').map((r) => ({ path: r.path, why: r.why })) });
    }
  }
  for (const [pid, b] of Object.entries(B.paths)) {
    const a = A.paths[pid];
    if (a && a.value === '예' && b.value !== '예') blocked.push({ path: pid, target: b.target, before: a.value, after: b.value });
  }
  const blockedIds = new Set(blocked.map((x) => x.path));
  const touched = [...new Set(blocked.map((x) => x.target))].sort();
  const noAlternative = [];
  for (const cid of touched) {
    const alive = Object.entries(B.claims[cid].paths).filter(([, v]) => v === '예').map(([p]) => p).sort();
    if (alive.length) surviving.push({ claim: cid, paths: alive });
    else noAlternative.push(cid);
  }
  // 토대 공유로 함께 무너진 경로: 같은 사건으로 막힌 경로 둘이 독립이 아니면
  const shared = [];
  const bl = [...blockedIds].sort();
  for (let i = 0; i < bl.length; i++) for (let j = i + 1; j < bl.length; j++) {
    const r = independent(before, bl[i], bl[j], helpers);
    if (r.value !== '예') shared.push({ paths: [bl[i], bl[j]], why: r.why });
  }
  // 하위 주장: 상태·상한·넘김이 바뀐 명제를 전제로 쓴 결론 (전이, 50 §5 6단계)
  // 경로만 막히고 상태·상한이 그대로인 명제는 하위로 번지지 않는다 (과잉 재검토 금지)
  const moved = new Set([...changed.map((x) => x.claim), ...ceilings.map((x) => x.claim)]);
  const users = new Map();
  for (const p of evA.livePaths) for (const pr of p.premises) if (after.claims.has(pr.ref)) {
    if (!users.has(pr.ref)) users.set(pr.ref, new Set());
    users.get(pr.ref).add(p.target);
  }
  const downstream = new Set();
  const stack = [...moved];
  while (stack.length) { const c = stack.pop(); for (const u of users.get(c) || []) if (!downstream.has(u) && !moved.has(u)) { downstream.add(u); stack.push(u); } }
  for (const c of [...moved]) for (const u of users.get(c) || []) if (moved.has(u)) downstream.add(u);
  const review = new Set([...changed.map((x) => x.claim), ...downstream]);
  const kept = touched.filter((c) => !review.has(c) && !noAlternative.includes(c));
  return {
    trigger,
    summary: { review: review.size, kept: kept.length, no_alternative: noAlternative.length },
    changed, blocked, surviving, no_alternative: noAlternative, shared_foundation: shared,
    pending: pendingWhy, downstream: [...downstream].sort(), ceilings, overrides,
  };
}

// ── 생성 문서 ─────────────────────────────────────────────────────
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const ctxLine = (c) => Object.entries(c.context || {}).filter(([, v]) => v != null).map(([k, v]) => `${k}=${v}`).join(', ') || '—';

export function judgmentReport(state, cid, { label = '', cut = null, root = null, synthetic = false } = {}) {
  const ev = evaluate(state);
  const c = state.claims.get(cid);
  const sup = support(state, cid, ev), cl = ceiling(state, cid, ev), rq = reviewQueue(state, cid, ev);
  const openAlts = cl.above.flatMap((a) => a.blocking_alternatives);
  const overN = new Set([...(sup.overridden || []), ...cl.overridden.flatMap((x) => x.by)]).size;
  const blockedLayer = cl.above.length ? cl.above[cl.above.length - 1].layer : '—';
  const L = [];
  L.push(`# 판정 보고서 — ${cid}`, '');
  L.push(`> ${synthetic ? '**합성 데이터** · ' : ''}지지 층 ${cl.ceiling ?? '없음'} · 막힌 층 ${blockedLayer} · 남은 대안 ${openAlts.length} · 넘김 ${overN}`, '');
  L.push(`생성물이다. 원장 시점: 사건 ${cut ?? '—'}개${root ? ` (root ${root.slice(0, 12)}…)` : ''}${label ? ` · ${label}` : ''}.`, '');
  L.push('## 1. 주장', '', `- 문장: ${c.text}`, `- 유형: ${c.type}${c.layer ? ` · 층: ${c.layer}` : ''}`, `- 맥락: ${ctxLine(c)}`, `- 현재 지지: **${sup.status}**${sup.overridden ? ` (넘김: ${sup.overridden.join(', ')})` : ''}`, '');
  L.push('## 2. 층별로 어디까지 말할 수 있나', '', '| 층 | 명제 | 상태 | 막은 것 |', '|---|---|---|---|');
  const chainClaims = [...new Set([...cl.supported, ...cl.above.map((a) => a.claim)])];
  for (const lay of LAYERS) for (const id of chainClaims.filter((x) => state.claims.get(x).layer === lay).sort()) {
    const st = ev.status.get(id).value;
    const ab = cl.above.find((a) => a.claim === id);
    const why = ab ? [...ab.blocking_alternatives.map((b) => `대안 ${b.alt}`), ...ab.reasons.flatMap((r) => r.why.filter((w) => !/^링크.*대안/.test(w)))].join('; ') : '';
    L.push(`| ${lay} | ${id} ${esc(state.claims.get(id).text)} | ${st} | ${esc(why) || '—'} |`);
  }
  L.push('', `상한: **${cl.ceiling ?? '없음'}**. 상한은 이 주장과 그 전제 사슬 안에서 범위 있는 지지를 받는 가장 높은 층이다.`, '');
  L.push('## 3. 위층을 막은 대안과 빠진 대조군', '');
  if (!openAlts.length) L.push('없음.');
  else {
    L.push('| 대안 | 경로 | 내용 | 왜 남았나 | 풀려면 |', '|---|---|---|---|---|');
    for (const a of openAlts) {
      const alt = state.alts.get(a.alt);
      const need = alt?.shared?.value === '예' ? '상쇄 조건(theory 40) 판정' : '이 대안과 주장을 가르는 대조군과 판별 기록';
      L.push(`| ${a.alt} | ${a.path} | ${esc(a.text)} | ${esc(a.why)} | ${need} |`);
    }
  }
  L.push('', '## 4. 경로와 근거', '');
  if (!sup.paths.length) L.push('이 주장을 지지하는 경로가 없다.');
  for (const p of sup.paths) {
    const pth = state.paths.get(p.path);
    L.push(`### ${p.path} — ${p.value}`, '', `링크 ${pth.link.kind}: ${esc(pth.link.warrant)} → **${p.link.value}**${p.link.why.length ? ` (${esc(p.link.why.join('; '))})` : ''}`, '',
      '| 전제 | 역할 | 증거 | 적격성 판정 | 값 | 이유 |', '|---|---|---|---|---|---|');
    for (const x of p.premises) L.push(`| ${x.ref} | ${x.role} | ${x.evidence ?? '—'} | ${x.eligibility} | ${x.value} | ${esc(x.why.join('; ')) || '—'} |`);
    L.push('', `공동 조건: ${p.joint} · 충분성: ${p.sufficiency}`, '');
  }
  if (sup.rebuts.length) {
    L.push('반박 경로:', '');
    for (const r of sup.rebuts) L.push(`- ${r.id} via ${r.via}: ${r.value === '예' ? '심사됨 → 반영' : `${r.value} → 반영하지 않음 (심사 전)`}`);
    L.push('');
  }
  L.push('## 5. 추가 검증이 필요한 부분 (검토 순서)', '', '틀렸을 때 결과를 흉내 낼 수 있는 것을 앞에 둔다(원문 5-3). 순서만 정하고 판정에는 영향이 없다.', '');
  const todo = rq.queue.filter((q) => !(q.kind === 'alt' && q.resolved));
  if (!todo.length) L.push('없음.');
  todo.forEach((q, i) => L.push(`${i + 1}. ${q.kind === 'alt' ? `대안 ${q.id} (흉내 ${q.mimic}) — ${esc(q.text)}` : `전제 ${q.id}${q.if_wrong ? ` (틀리면 ${q.if_wrong})` : ''}`} · 경로 ${q.path} → ${q.claim}`));
  L.push('', '## 6. 보류와 넘김 기록', '');
  const ovs = [...state.overrides.values()].filter((o) => chainClaims.includes(o.target) || o.target === cid);
  if (!ovs.length) L.push('넘김 없음.');
  for (const o of ovs) L.push(`- ${o.id}: ${o.target} 의 보류를 ${o.by} 가 ${o.asof} 에 넘김 — ${esc(o.why)}`);
  if (cl.overridden.length) L.push('', `넘김에 기대는 지지: ${cl.overridden.map((x) => `${x.claim}(${x.by.join(', ')})`).join(', ')}`);
  L.push('', '## 7. 한계', '', ...LIMITS.map((x) => `- ${x}`));
  return L.join('\n') + '\n';
}

export function impactReport(r, { title, synthetic = false } = {}) {
  const L = [`# 변경 영향 보고서 — ${title}`, '',
    `> ${synthetic ? '**합성 데이터** · ' : ''}재검토 ${r.summary.review}건 · 유지 ${r.summary.kept}건 · 독립 대안 없음 ${r.summary.no_alternative}건`, ''];
  L.push('들어온 사건:', '', ...r.trigger.map((t) => `- ${t}`), '');
  const sec = (h, rows, empty = '없음.') => { L.push(`## ${h}`, ''); if (!rows.length) L.push(empty); else L.push(...rows); L.push(''); };
  sec('1. 상태가 바뀐 주장', r.changed.map((x) => `- ${x.claim}: ${x.before} → **${x.after}**${x.overridden ? ` (넘김 ${x.overridden.join(', ')})` : ''}`));
  sec('2. 막힌 경로', r.blocked.map((x) => `- ${x.path} (→ ${x.target}): ${x.before} → ${x.after}`));
  sec('3. 살아남은 독립 경로', r.surviving.map((x) => `- ${x.claim}: ${x.paths.join(', ')}`));
  sec('4. 독립 대안 없음', r.no_alternative.map((x) => `- ${x}: 지지하던 경로가 모두 막혔다`));
  sec('5. 토대 공유로 함께 무너진 경로', r.shared_foundation.map((x) => `- ${x.paths.join(' · ')}: ${x.why.join('; ')}`));
  sec('6. 보류로 바뀐 이유', r.pending.flatMap((x) => x.reasons.map((y) => `- ${x.claim} / ${y.path}: ${y.why.join('; ')}`)));
  sec('7. 하위 주장 (바뀐 주장을 전제로 쓴 결론)', r.downstream.map((x) => `- ${x}`));
  sec('8. 상한 변화', r.ceilings.map((x) => `- ${x.claim}: ${x.before ?? '없음'} → **${x.after ?? '없음'}**`));
  sec('9. 넘김 표시', r.overrides.map((x) => `- ${x.claim}: ${x.by.join(', ')}`));
  L.push('## 10. 한계', '', ...LIMITS.map((x) => `- ${x}`));
  return L.join('\n') + '\n';
}

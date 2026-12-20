#!/usr/bin/env node
// AITIA 근거 커널 K0 — 도메인 중립 원장 (WP1·WP2 최소판).
// Node 18+, 외부 의존성 0.
//
//   node engine/ledger.mjs check              원본 검사 (사슬·규칙·생성물 최신)
//   node engine/ledger.mjs build              생성 문서 다시 만들기
//   node engine/ledger.mjs apply <ops.json>   사건 덧붙이기 (유일한 쓰기 길)
//   node engine/ledger.mjs read <ID>          한 개체와 계산된 상태
//   node engine/ledger.mjs foundation <OBS-ID>... [--json]   원천 닫힘과 독립 원천 구간
//   node engine/ledger.mjs status <CLM-ID> [--json]          현재 지지와 판단 축 (WP3)
//   node engine/ledger.mjs ceiling <CLM-ID> [--json]         층별 상한과 막은 대안
//   node engine/ledger.mjs review <CLM-ID> [--json]          검토 순서
//   node engine/ledger.mjs independent <PTH> <PTH> [--json]  두 경로의 독립
//   node engine/ledger.mjs asof <last|last-N|seq|ISO시각> [--json]   그 시점까지 재생한 상태 (WP4)
//   node engine/ledger.mjs impact <seq|last|ops.json> [--json] [--out 파일] [--synthetic]   변경 영향 (ops.json 은 미리보기, 쓰지 않음)
//   node engine/ledger.mjs report <CLM-ID> [--asof 시점] [--out 파일] [--synthetic]   판정 보고서
//
// 포크 원본: theorymain `claude/awesome-galileo-ek70g8` 9d7edbd `tools/ledger.mjs` (M0).
// 가져온 것: 정준 직렬화, 해시 사슬, 끝 해시, 줄지 않는 카운터, 번호 사전, apply 단일 쓰기 길,
//   상태 비저장, 생성 문서 보호, 외부 스냅샷 동결, 사전등록·실행·판정 분리.
// 걷어낸 것: 뇌과학 태그, 종 기본값과 종 간극, 문헌 식별자 규칙, 속성 층의 분자·특성 칸, 산문 스캔.
// 규칙 번호: 이식한 규칙은 M0 번호를 그대로 쓴다(대응표 = 항등). 새 규칙은 40번부터. engine/SCHEMA.md 참고.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateObservation, OBS_KINDS, EVIDENCE_ROLE, statusOf } from './contracts/obs.mjs';
import { cutOf, snapshot, impact, judgmentReport, impactReport } from './report.mjs';
import { JUSTIFY_KINDS, JUSTIFY_NS, emptyJustify, replayJustify, validateJustify, evaluate, support, ceiling, reviewQueue, independent } from './justify.mjs';

// AITIA_LEDGER_ROOT 는 거부 말뭉치가 임시 사본을 검사할 때만 쓴다.
const ROOT = process.env.AITIA_LEDGER_ROOT
  ? path.resolve(process.env.AITIA_LEDGER_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const D = path.join(ROOT, 'data/ledger');
const P = {
  log: path.join(D, 'log.jsonl'),
  head: path.join(D, 'head.json'),
  meta: path.join(D, 'meta.json'),
  ns: path.join(D, 'namespaces.jsonl'),
};
const LEDGER_NAME = 'aitia/k0-ledger';

// ── 정준 직렬화와 해시 (M0 그대로) ────────────────────────────────
export function canon(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  const ks = Object.keys(v).filter((k) => v[k] !== undefined).sort();
  return '{' + ks.map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}
export const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
// 파일은 바이트 그대로 해시한다 (sha256sum 과 같은 값).
export const fileSha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const genesisPrev = () => sha256(LEDGER_NAME);
export const rootOf = (e) =>
  sha256(canon({ seq: e.seq, at: e.at, kind: e.kind, payload: e.payload, prev: e.prev }));

// ── 어휘 ──────────────────────────────────────────────────────────
const EVENT_KINDS = new Set([
  'claim.add', 'claim.revise', 'claim.retire',
  'obs.add', 'obs.revise', 'obs.retract',
  'evid.add',
  'ext.add',
  'prereg.add', 'run.add', 'prereg.judge',
  ...JUSTIFY_KINDS,   // WP3 정당화·대안 판별 (engine/justify.mjs)
]);
// 명제 유형 (CORE_ENGINE 5.1, theory 48 D02)
const CLAIM_TYPES = new Set(['empirical', 'hypothesis', 'approximation', 'decision', 'formal']);
// 결론 층 (원문 6-3). 경험적 주장만 층을 가진다.
const LAYERS = new Set(['판독값', '관찰', '효과', '기전']);
// 맥락 칸 (theory 48 D07). 경험적 주장은 키가 모두 있어야 한다. 모르면 null.
const CONTEXT_KEYS = ['대상', '종', '시료_매트릭스', '기기', '방법', '시간', '조건', '관심량', '용도'];
// 상태는 저장하지 않는다 (SCH-0034). 이 칸이 있으면 거부한다.
const STORED_STATUS = ['status', 'verified', 'approved', 'supported'];
const STANCES = new Set(['supports', 'contradicts']);
// 예측 판정 (M0 그대로)
const PREREG_KINDS = new Set(['computational', 'empirical']);
const CRIT_OPS = new Set(['<=', '>=', '==', 'between', 'equivalent']);
const VERDICTS = new Set(['agree', 'contradict', 'undecidable', 'no_criterion']);
const RUN_FORBIDDEN = ['verdict', 'pass', 'passed', 'supported', 'refuted', 'ok', 'success', 'conclusion'];
const EXT_MODES = new Set(['snapshot', 'reference']);

// ── 보고 ──────────────────────────────────────────────────────────
export class Report {
  constructor() { this.errors = []; this.warns = []; }
  err(where, rule, msg) { this.errors.push({ where, rule, msg }); }
  warn(where, rule, msg) { this.warns.push({ where, rule, msg }); }
  get ok() { return this.errors.length === 0; }
}

// ── 로그 읽기 + 사슬 검사 (규칙 13·14, M0 그대로) ──────────────────
export function readLog(rep) {
  if (!fs.existsSync(P.log)) return [];
  const raw = fs.readFileSync(P.log, 'utf8');
  const lines = raw.split('\n');
  if (raw.length && lines[lines.length - 1] !== '') rep?.err('log.jsonl', 13, '파일이 줄바꿈으로 끝나지 않는다');
  const events = [];
  let prev = genesisPrev();
  lines.forEach((line, i) => {
    if (line === '') return;
    const at = `log.jsonl:${i + 1}`;
    let e;
    try { e = JSON.parse(line); } catch { rep?.err(at, 13, 'JSON 파싱 실패'); return; }
    if (line !== canon(e)) rep?.err(at, 13, '정준 직렬화가 아니다 (키 정렬·공백)');
    if (e.seq !== events.length + 1) rep?.err(at, 13, `seq 불연속: ${e.seq} (기대 ${events.length + 1})`);
    if (e.prev !== prev) rep?.err(at, 13, '사슬 끊김 — prev 가 앞 줄의 root 와 다르다');
    if (e.root !== rootOf(e)) rep?.err(at, 13, 'root 가 내용과 맞지 않는다 (줄 변조)');
    if (!EVENT_KINDS.has(e.kind)) rep?.err(at, 13, `알 수 없는 사건 종류: ${e.kind}`);
    prev = e.root;
    events.push(e);
  });
  if (fs.existsSync(P.head)) {
    const head = JSON.parse(fs.readFileSync(P.head, 'utf8'));
    const last = events[events.length - 1];
    const curRoot = last ? last.root : genesisPrev();
    if (head.root !== curRoot) rep?.err('head.json', 14, '끝 해시가 로그의 마지막 root 와 다르다');
    if (head.count !== events.length) rep?.err('head.json', 14, `count 불일치: ${head.count} ≠ ${events.length}`);
    if (head.ledger !== LEDGER_NAME) rep?.err('head.json', 14, 'ledger 이름 불일치');
  } else if (events.length) {
    rep?.err('head.json', 14, '끝 해시 파일이 없다');
  }
  return events;
}

// ── 사건 재생 → 상태 (저장하지 않고 매번 계산) ────────────────────
export function replay(events, rep) {
  const claims = new Map(), obs = new Map(), evids = new Map(), exts = new Map(), pregs = new Map(), runs = [];
  const J = emptyJustify();
  const reviseOf = (m, p, at, what) => {
    const x = m.get(p.id);
    if (!x) { rep?.err(at, 20, `없는 ${what}을(를) 고친다: ${p.id}`); return; }
    if (!String(p.why ?? '').trim()) { rep?.err(at, 20, 'revise 에 why 가 없다'); return; }
    if (typeof p.revises !== 'number') { rep?.err(at, 20, 'revise 에 revises(대상 seq) 가 없다'); return; }
    Object.assign(x, p.set || {});
    x.revisions.push({ seq: p._seq, why: p.why });
  };
  const retireOf = (m, p, at, e, what) => {
    const x = m.get(p.id);
    if (!x) { rep?.err(at, 20, `없는 ${what}을(를) 철회한다: ${p.id}`); return; }
    if (!String(p.why ?? '').trim()) { rep?.err(at, 20, '철회에 why 가 없다'); return; }
    x.retired = true; x.retired_why = p.why; x.retired_at = e.at; x.retired_seq = e.seq;
  };
  for (const e of events) {
    const at = `seq ${e.seq}`;
    const p = { ...(e.payload || {}), _seq: e.seq };
    switch (e.kind) {
      case 'claim.add':
        if (claims.has(p.id)) { rep?.err(at, 1, `명제 번호 재사용: ${p.id}`); break; }
        claims.set(p.id, { ...e.payload, seq: e.seq, retired: false, revisions: [] });
        break;
      case 'claim.revise': reviseOf(claims, p, at, '명제'); break;
      case 'claim.retire': retireOf(claims, p, at, e, '명제'); break;
      case 'obs.add':
        if (obs.has(p.id)) { rep?.err(at, 1, `관측 번호 재사용: ${p.id}`); break; }
        obs.set(p.id, { ...e.payload, seq: e.seq, retired: false, revisions: [] });
        break;
      case 'obs.revise': reviseOf(obs, p, at, '관측'); break;
      case 'obs.retract': retireOf(obs, p, at, e, '관측'); break;
      case 'evid.add':
        if (evids.has(p.id)) { rep?.err(at, 1, `근거 번호 재사용: ${p.id}`); break; }
        evids.set(p.id, { ...e.payload, seq: e.seq });
        break;
      case 'ext.add':
        if (exts.has(p.id)) { rep?.err(at, 1, `외부 스냅샷 번호 재사용: ${p.id}`); break; }
        exts.set(p.id, { ...e.payload, seq: e.seq });
        break;
      case 'prereg.add':
        if (pregs.has(p.id)) { rep?.err(at, 1, `사전등록 번호 재사용: ${p.id}`); break; }
        pregs.set(p.id, { ...e.payload, seq: e.seq, judgements: [] });
        break;
      case 'run.add':
        runs.push({ ...e.payload, seq: e.seq, at: e.at });
        break;
      case 'prereg.judge': {
        const pg = pregs.get(p.id);
        if (!pg) { rep?.err(at, 20, `없는 사전등록을 판정한다: ${p.id}`); break; }
        pg.judgements.push({ ...e.payload, seq: e.seq, at: e.at });
        break;
      }
      default:
        if (JUSTIFY_KINDS.includes(e.kind)) replayJustify(J, e, p, at, rep, retireOf);
    }
  }
  return { claims, obs, evids, exts, pregs, runs, ...J };
}

// ── 번호 사전 (규칙 16) ───────────────────────────────────────────
function loadNamespaces(rep) {
  const out = [];
  if (!fs.existsSync(P.ns)) { rep?.err('namespaces.jsonl', 16, '번호 사전이 없다'); return out; }
  for (const line of fs.readFileSync(P.ns, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const n = JSON.parse(line);
    out.push({ ...n, re: new RegExp('^' + n.pattern + '$') });
  }
  return out;
}
const idKind = (id, nss) => nss.find((n) => n.re.test(String(id)));

function cycleIn(graph) {
  const WHITE = 0, GREY = 1, BLACK = 2;
  const color = new Map([...graph.keys()].map((k) => [k, WHITE]));
  const stack = [];
  const visit = (n) => {
    color.set(n, GREY); stack.push(n);
    for (const m of graph.get(n) || []) {
      if (!color.has(m)) continue;
      if (color.get(m) === GREY) return [...stack.slice(stack.indexOf(m)), m];
      if (color.get(m) === WHITE) { const f = visit(m); if (f) return f; }
    }
    stack.pop(); color.set(n, BLACK); return null;
  };
  for (const n of graph.keys()) if (color.get(n) === WHITE) { const f = visit(n); if (f) return f; }
  return null;
}

// ── 원천 닫힘과 독립 원천 구간 (WP2, M0 PROP 방식의 일반화) ─────────
// foundation(x): derived_from 을 끝까지 따라가 원천(origin)을 모은다. 저장하지 않고 매번 계산.
export function foundation(obsMap, ids) {
  const seen = new Set(), roots = [];
  const stack = [...ids];
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    const o = obsMap.get(id);
    if (!o) continue;
    const parents = o.derived_from || [];
    if (parents.length) stack.push(...parents);
    else roots.push({ id, origin: o.origin || null });
  }
  roots.sort((a, b) => (a.id < b.id ? -1 : 1));
  return roots;
}
export function independentSources(roots) {
  // 토대 공유 (I06): dataset·lot·sample·instrument 중 하나라도 같으면 같은 원천. 공유는 전이된다
  // (A~B, B~C 이면 A~C) — 합집합 찾기로 묶는다. 이 네 칸이 모두 비고 group 만 있으면 group 으로 묶는다.
  const SHARED = ['dataset', 'lot', 'sample', 'instrument'];
  const parent = new Map();
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb); };
  const owner = new Map();   // 열쇠 → 처음 가진 뿌리
  let unknown = 0;
  for (const r of roots) {
    const o = r.origin || {};
    const keys = SHARED.filter((k) => o[k] != null && o[k] !== '').map((k) => `${k}=${o[k]}`);
    if (!keys.length && o.group != null && o.group !== '') keys.push(`group=${o.group}`);
    if (!keys.length) { unknown += 1; continue; }
    parent.set(r.id, r.id);
    for (const k of keys) { if (owner.has(k)) union(owner.get(k), r.id); else owner.set(k, r.id); }
  }
  const known = new Set([...parent.keys()].map(find)).size;
  // 미상은 아는 원천 중 하나일 수도, 모두 다를 수도 있다 → 구간 [min, max].
  return { min: known || (unknown ? 1 : 0), max: known + unknown, known, unknown };
}

// ── 검사 ──────────────────────────────────────────────────────────
export function validate(state, rep) {
  const { claims, obs, evids, exts, pregs, runs } = state;
  const nss = loadNamespaces(rep);

  // ── 외부 스냅샷·참조 (규칙 31)
  for (const [id, x] of exts) {
    const at = `ext/${id}`;
    if (!idKind(id, nss)) rep.err(at, 16, '번호 사전에 없는 번호 모양');
    const mode = x.mode ?? 'snapshot';
    if (!EXT_MODES.has(mode)) { rep.err(at, 31, `알 수 없는 mode: ${mode}`); continue; }
    for (const k of ['repo', 'path', 'sha256'])
      if (!String(x[k] ?? '').trim()) rep.err(at, 31, `${k} 가 비었다`);
    if (!/^[0-9a-f]{64}$/.test(String(x.sha256 ?? ''))) rep.err(at, 31, 'sha256 이 64자리 해시가 아니다');
    // 고정: git 저장소면 40자리 커밋, git 이 아닌 내려받은 자료면 retrieved(받은 날짜)+url. 둘 다 없으면 판을 특정할 수 없다.
    const gitPinned = /^[0-9a-f]{40}$/.test(String(x.commit ?? ''));
    const filePinned = x.commit == null && mode === 'reference' && /^\d{4}-\d{2}-\d{2}$/.test(String(x.retrieved ?? '')) && /^https?:\/\//.test(String(x.url ?? ''));
    if (!gitPinned && !filePinned)
      rep.err(at, 31, `판이 고정되지 않았다 — commit 이 40자리 해시가 아니고(${x.commit}) retrieved+url 도 없다`);
    if (mode === 'snapshot') {
      // 복사해 동결한 바이트가 그대로인가
      const full = path.join(ROOT, x.path || '');
      if (!x.path || !fs.existsSync(full)) { rep.err(at, 31, `스냅샷 파일이 없다: ${x.path}`); continue; }
      const got = fileSha(full);
      if (got !== x.sha256) { rep.err(at, 31, `스냅샷이 바뀌었다 — 기록 ${String(x.sha256).slice(0, 12)}… 실제 ${got.slice(0, 12)}…`); continue; }
      let snap;
      try { snap = JSON.parse(fs.readFileSync(full, 'utf8')); } catch { rep.err(at, 31, '스냅샷이 JSON 이 아니다'); continue; }
      if (snap.source?.commit !== x.commit) rep.err(at, 31, `스냅샷 안의 commit 이 사건과 다르다: ${snap.source?.commit}`);
    } else {
      // 참조: 복사하지 않는다(사용 권한 확인 전). 고정 커밋의 파일 해시만 기록하고, 저장소가 곁에 있으면 대조한다.
      if (path.isAbsolute(String(x.path ?? '')) || String(x.path ?? '').includes('..')) rep.err(at, 31, '참조 path 는 저장소 안의 상대 경로여야 한다');
      const rootVar = x.root_env;
      if (!/^[A-Z_][A-Z0-9_]*$/.test(String(rootVar ?? ''))) { rep.err(at, 31, 'root_env (저장소 위치를 담을 환경 변수 이름) 가 없다'); continue; }
      const repoRoot = process.env[rootVar];
      if (!repoRoot) { rep.warn(at, 31, `${rootVar} 가 없어 참조 파일을 대조하지 못했다 (U)`); continue; }
      const full = path.join(repoRoot, x.path);
      if (!fs.existsSync(full)) { rep.err(at, 31, `참조 파일이 없다: ${x.path}`); continue; }
      const got = fileSha(full);
      if (got !== x.sha256) rep.err(at, 31, `참조 파일이 기록과 다르다 — 고정한 판이 아닌 것을 보고 있다 (${got.slice(0, 12)}…)`);
    }
  }

  // ── 관측 (규칙 41–46, contracts/obs.mjs)
  const obsGraph = new Map();
  for (const [id, o] of obs) {
    const at = `obs/${id}`;
    if (!idKind(id, nss)) rep.err(at, 16, '번호 사전에 없는 번호 모양');
    for (const k of STORED_STATUS) if (k in o) rep.err(at, 7, `${k} 는 저장하지 않는다 — 근거에서 계산한다 (SCH-0034)`);
    for (const e of validateObservation(o)) rep.err(at, e.rule, e.msg);
    if (o.source?.ext && !exts.has(o.source.ext)) rep.err(at, 42, `source.ext 가 없는 외부 자료를 가리킨다: ${o.source.ext}`);
    if (o.execution?.input_sha256 && ![...exts.values()].some((x) => x.sha256 === o.execution.input_sha256))
      rep.err(at, 41, 'execution.input_sha256 이 어느 외부 자료(EXT)의 해시와도 맞지 않는다 — 계산 입력을 고정하지 않았다');
    const parents = Array.isArray(o.derived_from) ? o.derived_from : [];
    for (const pid of parents) if (!obs.has(pid)) rep.err(at, 43, `없는 관측에서 파생한다: ${pid}`);
    obsGraph.set(id, parents.filter((pid) => obs.has(pid)));
    // 파생본은 부모보다 강한 근거 지위를 가질 수 없다 (계산을 거쳐 실측이 되지 않는다)
    for (const pid of parents) {
      const par = obs.get(pid);
      if (par && OBS_KINDS.indexOf(o.kind) < OBS_KINDS.indexOf(par.kind))
        rep.err(at, 45, `${par.kind} 관측 ${pid} 에서 파생한 것을 ${o.kind} 로 적었다 — 파생으로 근거 지위가 올라가지 않는다`);
    }
    if (o.retired) rep.warn(at, 20, '철회된 관측');
  }
  const ocyc = cycleIn(obsGraph);
  if (ocyc) rep.err('obs', 43, '파생 순환: ' + ocyc.join(' <- '));

  // ── 명제 (규칙 1·2·3·7·40)
  const graph = new Map();
  for (const [id, c] of claims) {
    const at = `claims/${id}`;
    if (!idKind(id, nss)) rep.err(at, 16, '번호 사전에 없는 번호 모양');
    if (!String(c.text ?? '').trim()) rep.err(at, 1, 'text 가 비었다');
    for (const k of STORED_STATUS) if (k in c) rep.err(at, 7, `${k} 는 저장하지 않는다 — 근거에서 계산한다 (SCH-0034)`);
    if (!CLAIM_TYPES.has(c.type)) rep.err(at, 40, `알 수 없는 type: ${c.type}`);
    if (c.type === 'empirical') {
      if (!LAYERS.has(c.layer)) rep.err(at, 40, `경험적 주장의 layer 가 어휘 밖이다: ${c.layer} (판독값|관찰|효과|기전)`);
      const ctx = c.context;
      if (!ctx || typeof ctx !== 'object') rep.err(at, 40, '경험적 주장에 context 가 없다');
      else for (const k of CONTEXT_KEYS) if (!(k in ctx)) rep.err(at, 40, `context.${k} 키가 없다 — 모르면 null`);
    } else if (c.layer != null && !LAYERS.has(c.layer)) rep.err(at, 40, `layer 가 어휘 밖이다: ${c.layer}`);
    const prem = (c.premises || []).filter((p) => {
      if (!claims.has(p)) { rep.err(at, 2, `없는 명제를 전제로 가리킨다: ${p}`); return false; }
      return true;
    });
    graph.set(id, prem);
  }
  const cyc = cycleIn(graph);
  if (cyc) rep.err('claims', 3, '전제 그래프에 순환: ' + cyc.join(' -> '));

  // ── 근거 연결 (규칙 44·48, I14)
  for (const [id, ev] of evids) {
    const at = `evid/${id}`;
    if (!idKind(id, nss)) rep.err(at, 16, '번호 사전에 없는 번호 모양');
    const o = obs.get(ev.obs), c = claims.get(ev.claim);
    if (!o) rep.err(at, 48, `없는 관측을 가리킨다: ${ev.obs}`);
    if (!c) rep.err(at, 48, `없는 명제를 가리킨다: ${ev.claim}`);
    if (!STANCES.has(ev.stance)) rep.err(at, 48, `알 수 없는 stance: ${ev.stance}`);
    if (!String(ev.why ?? '').trim()) rep.err(at, 48, 'why 가 비었다');
    if (o && c) {
      const allowed = EVIDENCE_ROLE[o.kind] || [];
      if (!allowed.includes(c.type))
        rep.err(at, 44, `${o.kind} 관측은 ${c.type} 주장의 근거가 될 수 없다 (허용: ${allowed.join(', ') || '없음'}) — I14`);
      if (o.retired) rep.warn(at, 44, `철회된 관측 ${ev.obs} 을 근거로 건다`);
    }
  }

  // ── 예측 판정 (규칙 34–37, M0 그대로. 대상은 명제 또는 관측)
  const runBySeq = new Map(runs.map((r) => [r.seq, r]));
  const frozen = new Set([...exts.values()].map((x) => x.sha256));
  for (const r of runs) {
    const at = `run/seq ${r.seq}`;
    if (!pregs.has(r.prereg)) { rep.err(at, 35, `없는 사전등록을 가리킨다: ${r.prereg}`); continue; }
    const pg = pregs.get(r.prereg);
    if (r.seq <= pg.seq) rep.err(at, 35, '실행이 사전등록보다 앞선다 — 기준은 데이터를 보기 전에 박혀야 한다');
    for (const k of RUN_FORBIDDEN)
      if (k in r || (r.output && typeof r.output === 'object' && k in r.output))
        rep.err(at, 35, `실행기 출력에 판결 칸 '${k}' 가 있다 — 판결은 판정자만 내린다 (SCH-0113)`);
    for (const k of ['engine', 'input_sha256'])
      if (!String(r[k] ?? '').trim()) rep.err(at, 35, `${k} 가 비었다`);
    if (!r.output || typeof r.output !== 'object') rep.err(at, 35, 'output 이 객체가 아니다');
    if (r.input_sha256 && !frozen.has(r.input_sha256))
      rep.err(at, 35, `input_sha256 이 어느 동결 스냅샷·고정 참조와도 맞지 않는다: ${String(r.input_sha256).slice(0, 12)}…`);
  }
  for (const [id, pg] of pregs) {
    const at = `prereg/${id}`;
    if (!idKind(id, nss)) rep.err(at, 16, '번호 사전에 없는 번호 모양');
    if (!PREREG_KINDS.has(pg.kind)) rep.err(at, 34, `알 수 없는 kind: ${pg.kind}`);
    if (!String(pg.question ?? '').trim()) rep.err(at, 34, 'question 이 비었다');
    const bl = pg.blind;
    if (bl == null || typeof bl !== 'object') rep.err(at, 34, 'blind 키가 없다 — 예측자가 관찰을 못 보았는지 사실대로 적는다 (SCH-0032)');
    else {
      if (typeof bl.achieved !== 'boolean') rep.err(at, 34, 'blind.achieved 가 참/거짓이 아니다');
      if (bl.achieved === false && !String(bl.why ?? '').trim())
        rep.err(at, 34, 'blind.achieved 가 거짓인데 why 가 비었다 — 왜 가려지지 않았는지 적는다');
    }
    if (!(claims.has(pg.target) || obs.has(pg.target))) rep.err(at, 34, `target 이 없는 명제·관측이다: ${pg.target}`);
    if (!('criteria' in pg)) rep.err(at, 34, 'criteria 키가 없다 — 기준이 없으면 null 로 명시한다');
    const cr = pg.criteria;
    if (cr != null) {
      if (!String(cr.metric ?? '').trim()) rep.err(at, 34, 'criteria.metric 이 비었다');
      if (!CRIT_OPS.has(cr.op)) rep.err(at, 34, `알 수 없는 criteria.op: ${cr.op}`);
      if (!String(cr.unit ?? '').trim()) rep.err(at, 34, 'criteria.unit 이 비었다');
      if (cr.op === 'equivalent' && typeof cr.margin !== 'number')
        rep.err(at, 34, "op 가 equivalent 인데 margin 이 없다 — '차이 없음' 은 동등성 여유로만 주장한다 (SCH-0193)");
      if (cr.op === 'between' && !(typeof cr.low === 'number' && typeof cr.high === 'number'))
        rep.err(at, 34, 'op 가 between 인데 low/high 가 숫자가 아니다');
      if (cr.op !== 'between' && typeof cr.threshold !== 'number')
        rep.err(at, 34, 'criteria.threshold 가 숫자가 아니다');
    } else if (!String(pg.decision_rule ?? '').trim()) {
      rep.err(at, 34, 'criteria 가 null 인데 decision_rule 도 비었다 — 어떻게 가릴지는 적어야 한다');
    }
    if (pg.kind === 'computational' && !String(pg.engine ?? '').trim())
      rep.err(at, 34, 'kind 가 computational 인데 engine 이 없다 — 무엇으로 계산할지 미리 적는다');
    for (const j of pg.judgements) {
      const jat = `prereg/${id} 판정 seq ${j.seq}`;
      if (!VERDICTS.has(j.verdict)) { rep.err(jat, 36, `알 수 없는 verdict: ${j.verdict}`); continue; }
      if (!String(j.why ?? '').trim()) rep.err(jat, 36, 'why 가 비었다');
      if (pg.blind?.achieved === false && j.exploratory !== true)
        rep.err(jat, 36, 'blind.achieved 가 거짓인 사전등록의 판정에는 exploratory: true 가 있어야 한다 — 이것은 검증이 아니다');
      if (pg.blind?.achieved === true && j.exploratory === true)
        rep.err(jat, 36, 'blind.achieved 가 참인데 판정을 exploratory 로 적었다');
      const run = runBySeq.get(j.run);
      if (typeof j.run !== 'number' || !run) { rep.err(jat, 36, `run (실행 seq) 이 없거나 가리키는 실행이 없다: ${j.run}`); continue; }
      if (run.prereg !== id) rep.err(jat, 36, `다른 사전등록의 실행을 판정한다: ${run.prereg}`);
      if (j.seq <= run.seq) rep.err(jat, 36, '판정이 실행보다 앞선다');
      const observed = cr == null ? null : run.output?.[cr.metric];
      const recomputed = judgeOf(cr, observed);
      if (recomputed !== j.verdict)
        rep.err(jat, 37, `적은 판정 '${j.verdict}' 이 기준에서 다시 센 '${recomputed}' 과 다르다 (관측 ${cr?.metric}=${observed})`);
    }
    if (!pg.judgements.length) rep.warn(at, 34, '아직 판정되지 않았다 (열린 사전등록)');
  }

  // ── 카운터: 줄지 않고, 쓰인 최대 번호보다 커야 한다 (규칙 15)
  if (fs.existsSync(P.meta)) {
    const meta = JSON.parse(fs.readFileSync(P.meta, 'utf8'));
    const maxOf = (keys, re) => [...keys].reduce((a, k) => Math.max(a, Number(String(k).match(re)?.[1] ?? 0)), 0);
    const used = {
      CLM: maxOf(claims.keys(), /^CLM-(\d+)$/), OBS: maxOf(obs.keys(), /^OBS-(\d+)$/),
      EVD: maxOf(evids.keys(), /^EVD-(\d+)$/), EXT: maxOf(exts.keys(), /^EXT-(\d+)$/),
      PRE: maxOf(pregs.keys(), /^PRE-(\d+)$/),
      ...Object.fromEntries(JUSTIFY_NS.map(([ns, key]) => [ns, maxOf(state[key].keys(), new RegExp(`^${ns}-(\\d+)$`))])),
    };
    for (const [k, v] of Object.entries(used)) {
      if (v === 0) continue;
      const next = meta.next?.[k];
      if (typeof next !== 'number') rep.err('meta.json', 15, `카운터 next.${k} 가 없다`);
      else if (next <= v) rep.err('meta.json', 15, `카운터 next.${k}=${next} 가 쓰인 최대 번호 ${v} 보다 크지 않다`);
    }
  } else rep.err('meta.json', 15, '카운터 파일이 없다');

  // ── 정당화·대안 판별 (규칙 50–57, engine/justify.mjs)
  validateJustify(state, rep, (id) => !!idKind(id, nss));
  return state;
}

// 기준과 관측에서 판정을 다시 센다 (M0 그대로).
export function judgeOf(criteria, observed) {
  if (criteria == null) return 'no_criterion';
  if (typeof observed !== 'number' || !Number.isFinite(observed)) return 'undecidable';
  const { op, threshold, low, high, margin } = criteria;
  switch (op) {
    case '<=': return observed <= threshold ? 'agree' : 'contradict';
    case '>=': return observed >= threshold ? 'agree' : 'contradict';
    case '==': return observed === threshold ? 'agree' : 'contradict';
    case 'between':
      if (typeof low !== 'number' || typeof high !== 'number') return 'undecidable';
      return observed >= low && observed <= high ? 'agree' : 'contradict';
    case 'equivalent':
      if (typeof margin !== 'number') return 'undecidable';
      return Math.abs(observed - threshold) <= margin ? 'agree' : 'contradict';
    default: return 'undecidable';
  }
}

// ── 계산되는 근거 상태 (저장하지 않음) ────────────────────────────
// 명제마다: 걸린 근거를 관측 종류별로 센다. measured 근거가 없는 경험적 주장은 '실측 근거 없음'.
export function claimEvidence(state, cid) {
  const c = state.claims.get(cid);
  const links = [...state.evids.values()].filter((e) => e.claim === cid && state.obs.has(e.obs));
  const live = links.filter((e) => !state.obs.get(e.obs).retired);
  const byKind = {};
  for (const e of live) { const k = state.obs.get(e.obs).kind; byKind[k] = (byKind[k] || 0) + 1; }
  const sup = live.filter((e) => e.stance === 'supports'), con = live.filter((e) => e.stance === 'contradicts');
  const roots = foundation(state.obs, sup.map((e) => e.obs));
  const ind = independentSources(roots);
  let verdict;
  if (c.retired) verdict = 'retired';
  else if (!live.length) verdict = 'no-evidence';
  else if (sup.length && con.length) verdict = 'conflicting';
  else if (con.length) verdict = 'contradicted';
  else if (c.type === 'empirical' && !byKind.measured) verdict = 'no-measured-evidence';
  else verdict = 'evidence-linked';
  return { verdict, byKind, supports: sup.length, contradicts: con.length, independent: ind,
           retracted_links: links.length - live.length };
}

// ── 생성 문서 (시각·난수 금지, 같은 원본이면 같은 바이트) ──────────
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
function genStatus(state) {
  const { claims, obs, evids, exts, pregs } = state;
  const L = ['# K0 원장 상태 (생성물)', '',
    '> 생성물이다 — 원본은 `data/ledger/log.jsonl`. 손으로 고치지 않는다. 모든 상태는 저장하지 않고 계산한다.', '',
    '## 관측', '', '| 관측 | 근거 지위 | 종류 | 단위 | 출처 | 원천 닫힘 | 철회 |', '|---|---|---|---|---|---|---|'];
  for (const id of [...obs.keys()].sort()) {
    const o = obs.get(id), roots = foundation(obs, [id]);
    L.push(`| ${id} | ${statusOf(o)} | ${o.kind} | ${esc(o.unit ?? 'null')} | ${o.source?.ext ?? '—'} | ${roots.map((r) => r.id).join(', ')} | ${o.retired ? '예' : ''} |`);
  }
  L.push('', '## 명제', '', '| 명제 | 유형 | 층 | 근거 상태 | 근거(종류별) | 독립 원천 |', '|---|---|---|---|---|---|');
  for (const id of [...claims.keys()].sort()) {
    const c = claims.get(id), e = claimEvidence(state, id);
    const kinds = Object.entries(e.byKind).map(([k, v]) => `${k} ${v}`).join(', ') || '—';
    L.push(`| ${id} | ${c.type} | ${c.layer ?? '—'} | ${e.verdict} | ${kinds} | ${e.independent.min}–${e.independent.max} |`);
  }
  L.push('', '## 사전등록', '', '| 사전등록 | 대상 | 가려짐 | 판정 |', '|---|---|---|---|');
  for (const id of [...pregs.keys()].sort()) {
    const pg = pregs.get(id);
    const j = pg.judgements.map((x) => `${x.verdict}${x.exploratory ? ' (탐색)' : ''}`).join(', ') || '열림';
    L.push(`| ${id} | ${pg.target} | ${pg.blind?.achieved ? '예' : '아니오'} | ${j} |`);
  }
  L.push('', '## 외부 자료', '', '| 번호 | 방식 | 저장소 | 커밋 | 경로 |', '|---|---|---|---|---|');
  for (const id of [...exts.keys()].sort()) {
    const x = exts.get(id);
    L.push(`| ${id} | ${x.mode ?? 'snapshot'} | ${esc(x.repo)} | ${x.commit ? String(x.commit).slice(0, 7) : `받은 날 ${x.retrieved}`} | ${esc(x.path)} |`);
  }
  if (state.paths.size) {
    const ev = evaluate(state);
    L.push('', '## 정당화 (WP3)', '', '| 명제 | 현재 지지 | 상한 | 경로 | 넘김 | 미해결 대안 |', '|---|---|---|---|---|---|');
    for (const id of [...claims.keys()].sort()) {
      const st = ev.status.get(id), ps = ev.livePaths.filter((p) => p.target === id);
      if (!ps.length && !st.rebuts.length) continue;
      const cl = ceiling(state, id, ev);
      const open = ps.flatMap((p) => ev.detail.get(p.id).link.alts.filter((a) => a.value !== '예').map((a) => a.id));
      L.push(`| ${id} | ${st.value} | ${cl.ceiling ?? '—'} | ${ps.map((p) => `${p.id} ${ev.pathVal.get(p.id)}`).join(', ')} | ${st.overridden ? st.overridden.join(', ') : ''} | ${open.join(', ') || '—'} |`);
    }
  }
  L.push('', `근거 연결 ${evids.size}개.` + (state.paths.size ? ` 경로 ${state.paths.size} · 판정 ${state.assess.size} · 대안 ${state.alts.size} · 판별 ${state.discs.size} · 반박 ${state.defeats.size} · 넘김 ${state.overrides.size}.` : ''));
  return L.join('\n');
}
const GENERATED = [['data/ledger/STATUS.md', genStatus]];

export function build(state, { write }) {
  const rep = new Report();
  for (const [rel, gen] of GENERATED) {
    const full = path.join(ROOT, rel);
    const next = gen(state) + '\n';
    const cur = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
    if (write) { if (cur !== next) fs.writeFileSync(full, next); }
    else if (cur !== next) rep.err(rel, 18, '생성물이 원본과 다르다 — build 를 돌려야 한다 (또는 손으로 고쳤다)');
  }
  return rep;
}

// ── 쓰기 — 유일한 길 ──────────────────────────────────────────────
const COUNTERS = [['CLM', /^CLM-(\d+)$/], ['OBS', /^OBS-(\d+)$/], ['EVD', /^EVD-(\d+)$/], ['EXT', /^EXT-(\d+)$/], ['PRE', /^PRE-(\d+)$/],
  ...JUSTIFY_NS.map(([ns]) => [ns, new RegExp(`^${ns}-(\\d+)$`)])];
function cmdApply(file) {
  const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ops = spec.ops || [];
  if (!ops.length) { console.error('ops 가 비었다'); return 2; }
  const rep0 = new Report();
  const events = readLog(rep0);
  if (!rep0.ok) { printRep(rep0); console.error('\n기존 로그가 깨져 있다 — 덧붙이지 않는다.'); return 1; }
  // 덧붙이기 전에 검사한다: 새 사건까지 재생해 오류가 생기면 쓰지 않는다.
  let prev = events.length ? events[events.length - 1].root : genesisPrev();
  let seq = events.length;
  const added = [];
  for (const op of ops) {
    if (!EVENT_KINDS.has(op.kind)) { console.error(`알 수 없는 사건 종류: ${op.kind}`); return 2; }
    seq += 1;
    const e = { seq, at: op.at || spec.at, kind: op.kind, payload: op.payload, prev };
    if (!e.at) { console.error('at (시각) 이 없다'); return 2; }
    e.root = rootOf(e);
    added.push(e);
    prev = e.root;
  }
  const trial = new Report();
  validate(replay([...events, ...added], trial), trial);
  const before = new Report();
  validate(replay(events, before), before);
  const fresh = trial.errors.filter((x) => !before.errors.some((y) => y.where === x.where && y.rule === x.rule && y.msg === x.msg))
    .filter((x) => x.rule !== 15);   // 카운터는 아래에서 올린다
  if (fresh.length) { printRep({ errors: fresh, warns: [] }); console.error('\n새 사건이 규칙을 어긴다 — 덧붙이지 않는다.'); return 1; }
  fs.mkdirSync(D, { recursive: true });
  fs.appendFileSync(P.log, added.map(canon).join('\n') + '\n');
  fs.writeFileSync(P.head, JSON.stringify({ ledger: LEDGER_NAME, count: seq, root: prev }, null, 2) + '\n');
  const meta = fs.existsSync(P.meta) ? JSON.parse(fs.readFileSync(P.meta, 'utf8')) : { next: {} };
  for (const op of ops) for (const [k, re] of COUNTERS) {
    const m = String(op.payload?.id ?? '').match(re);
    if (m) meta.next[k] = Math.max(meta.next[k] || 1, Number(m[1]) + 1);
  }
  fs.writeFileSync(P.meta, JSON.stringify(meta, null, 2) + '\n');
  console.log(`사건 ${ops.length}개 덧붙임 — seq ${seq}, root ${prev.slice(0, 12)}…`);
  return cmdCheck({ fix: true });
}

function printRep(rep) {
  if (rep.errors.length) {
    console.log(`\x1b[31mERROR ${rep.errors.length}\x1b[0m`);
    for (const e of rep.errors) console.log(`  [규칙${String(e.rule).padStart(2)}] ${e.where}: ${e.msg}`);
  }
  if (rep.warns.length) {
    console.log(`\x1b[33mWARN ${rep.warns.length}\x1b[0m`);
    for (const w of rep.warns) console.log(`  [규칙${String(w.rule).padStart(2)}] ${w.where}: ${w.msg}`);
  }
}

export function loadState() {
  const rep = new Report();
  const events = readLog(rep);
  const state = replay(events, rep);
  validate(state, rep);
  return { rep, events, state };
}

function cmdCheck({ fix = false } = {}) {
  const { rep, events, state } = loadState();
  const brep = build(state, { write: fix });
  rep.errors.push(...brep.errors);
  printRep(rep);
  const kinds = {};
  for (const o of state.obs.values()) kinds[o.kind] = (kinds[o.kind] || 0) + 1;
  console.log(`\n사건 ${events.length} · 명제 ${state.claims.size} · 관측 ${state.obs.size} (${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(', ') || '—'}) · 근거 연결 ${state.evids.size} · 외부 ${state.exts.size} · 사전등록 ${state.pregs.size} · 실행 ${state.runs.length}`);
  console.log(`error ${rep.errors.length} · warn ${rep.warns.length}`);
  return rep.errors.length ? 1 : 0;
}

function cmdRead(id) {
  const { state } = loadState();
  const o = state.obs.get(id), c = state.claims.get(id);
  if (o) {
    const roots = foundation(state.obs, [id]);
    console.log(JSON.stringify({ id, kind: o.kind, execution: o.execution ?? null, unit: o.unit, uncertainty: o.uncertainty,
      conditions: o.conditions, version: o.version, scope: o.scope, foundation: roots, retired: o.retired }, null, 2));
    return 0;
  }
  if (c) { console.log(JSON.stringify({ id, type: c.type, layer: c.layer ?? null, text: c.text, evidence: claimEvidence(state, id) }, null, 2)); return 0; }
  console.error(`없는 번호: ${id}`); return 2;
}

function cmdJustify(cmd, args, json) {
  const { state } = loadState();
  const ids = args.filter((x) => !x.startsWith('--'));
  let out;
  if (cmd === 'independent') {
    if (ids.length !== 2 || !ids.every((x) => state.paths.has(x))) { console.error('경로 번호 두 개가 필요하다'); return 2; }
    out = independent(state, ids[0], ids[1], { foundation, independentSources });
  } else {
    if (!state.claims.has(ids[0])) { console.error(`없는 명제: ${ids[0]}`); return 2; }
    out = { status: support, ceiling, review: reviewQueue }[cmd](state, ids[0]);
  }
  console.log(json ? canon(out) : JSON.stringify(out, null, 2));
  return 0;
}

// 옵션 읽기: --key value
const optOf = (args, k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const posOf = (args) => args.filter((x, i) => !x.startsWith('--') && !(i > 0 && ['--out', '--asof'].includes(args[i - 1])));
const describe = (e) => `seq ${e.seq} · ${e.kind} · ${e.payload?.id ?? ''}${e.payload?.why ? ` — ${e.payload.why}` : ''}`;
const emit = (args, text) => { const out = optOf(args, '--out'); if (out) { fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(out, text); } else process.stdout.write(text); };

function cmdAsof(args) {
  const rep = new Report();
  const events = readLog(rep);
  const n = cutOf(events, posOf(args)[0]);
  const state = replay(events.slice(0, n), null);
  const out = { cut: n, root: n ? events[n - 1].root : null, ...snapshot(state) };
  console.log(args.includes('--json') ? canon(out) : JSON.stringify(out, null, 2));
  return 0;
}

// 덧붙이기 전 사건을 만든다 (apply 와 같은 길, 쓰지 않음)
function buildEvents(events, spec) {
  let prev = events.length ? events[events.length - 1].root : genesisPrev();
  let seq = events.length;
  const added = [];
  for (const op of spec.ops || []) {
    if (!EVENT_KINDS.has(op.kind)) throw new Error(`알 수 없는 사건 종류: ${op.kind}`);
    seq += 1;
    const e = { seq, at: op.at || spec.at, kind: op.kind, payload: op.payload, prev };
    if (!e.at) throw new Error('at (시각) 이 없다');
    e.root = rootOf(e);
    added.push(e); prev = e.root;
  }
  return added;
}

function cmdImpact(args) {
  const rep = new Report();
  const events = readLog(rep);
  if (!rep.ok) { printRep(rep); return 1; }
  const arg = posOf(args)[0];
  let before, after, trigger, title;
  if (/\.json$/.test(String(arg))) {
    const added = buildEvents(events, JSON.parse(fs.readFileSync(arg, 'utf8')));
    const trial = new Report();
    validate(replay([...events, ...added], trial), trial);
    const base = new Report();
    validate(replay(events, base), base);
    const fresh = trial.errors.filter((x) => !base.errors.some((y) => y.where === x.where && y.rule === x.rule && y.msg === x.msg)).filter((x) => x.rule !== 15);
    if (fresh.length) { printRep({ errors: fresh, warns: [] }); console.error('\n미리보기 사건이 규칙을 어긴다.'); return 1; }
    before = replay(events, null); after = replay([...events, ...added], null);
    trigger = added.map((e) => `(미리보기) ${describe(e)}`); title = `미리보기 ${path.basename(arg)}`;
  } else {
    const n = cutOf(events, arg ?? 'last');
    if (n < 1) { console.error('사건이 없다'); return 2; }
    before = replay(events.slice(0, n - 1), null); after = replay(events.slice(0, n), null);
    trigger = [describe(events[n - 1])]; title = `seq ${n}`;
  }
  const r = impact(before, after, { foundation, independentSources }, trigger);
  emit(args, args.includes('--json') ? canon(r) + '\n' : impactReport(r, { title, synthetic: args.includes('--synthetic') }));
  return 0;
}

function cmdReport(args) {
  const rep = new Report();
  const events = readLog(rep);
  const n = cutOf(events, optOf(args, '--asof') ?? 'last');
  const state = replay(events.slice(0, n), null);
  const cid = posOf(args)[0];
  if (!state.claims.has(cid)) { console.error(`없는 명제: ${cid}`); return 2; }
  emit(args, judgmentReport(state, cid, { cut: n, root: n ? events[n - 1].root : null, synthetic: args.includes('--synthetic') }));
  return 0;
}

function cmdFoundation(ids, json) {
  const { state } = loadState();
  const roots = foundation(state.obs, ids);
  const ind = independentSources(roots);
  const out = { ids, roots: roots.map((r) => r.id), independent: ind };
  console.log(json ? canon(out) : `원천 ${out.roots.join(', ')} · 독립 원천 ${ind.min}–${ind.max}`);
  return 0;
}

// ── CLI ───────────────────────────────────────────────────────────
const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (invokedDirectly) {
  const [, , cmd, ...rest] = process.argv;
  switch (cmd) {
    case 'check': process.exit(cmdCheck());
    case 'build': process.exit(cmdCheck({ fix: true }));
    case 'apply': process.exit(cmdApply(rest[0]));
    case 'read': process.exit(cmdRead(rest[0]));
    case 'foundation': process.exit(cmdFoundation(rest.filter((x) => !x.startsWith('--')), rest.includes('--json')));
    case 'status': case 'ceiling': case 'review': case 'independent': process.exit(cmdJustify(cmd, rest, rest.includes('--json')));
    case 'asof': process.exit(cmdAsof(rest));
    case 'impact': process.exit(cmdImpact(rest));
    case 'report': process.exit(cmdReport(rest));
    default:
      console.log('사용법: node engine/ledger.mjs <check|build|apply|read|foundation|status|ceiling|review|independent|asof|impact|report>');
      process.exit(cmd ? 2 : 0);
  }
}

#!/usr/bin/env node
// theorymain 주장 원장 — 추가 전용 사건 로그 위의 검사·생성·조회 도구.
// Node 18+, 의존성 없음.
//
//   node tools/ledger.mjs check            원본 검사 (사슬·규칙·생성물 최신)
//   node tools/ledger.mjs build [--check]  생성 문서 다시 만들기 / 최신 여부만 확인
//   node tools/ledger.mjs read <ID> [--depth 0|1|2]
//   node tools/ledger.mjs apply <ops.json> 사건 덧붙이기 (유일한 쓰기 길)
//   node tools/ledger.mjs stat
//
// 설계 근거 카드 (Duckiteat/SCHEMA_DATA):
//   SCH-0001 의미 없는 고정 번호 · SCH-0003 영구 결번·줄지 않는 카운터
//   SCH-0017 해시 사슬 추가 전용 장부 · SCH-0192 권위는 정준 텍스트
//   SCH-0034 계산할 수 있는 상태는 저장하지 않는다
//   SCH-0046 원본은 기계용, 사람 문서는 생성물 · SCH-0096 번호 사전
//   SCH-0101 근거 수준마다 필수 칸 · SCH-0102 모름을 칸으로 명시한다

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// THEORYMAIN_ROOT 는 거부 말뭉치가 임시 사본을 검사할 때만 쓴다.
const ROOT = process.env.THEORYMAIN_ROOT
  ? path.resolve(process.env.THEORYMAIN_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = {
  log: path.join(ROOT, 'ledger/log.jsonl'),
  head: path.join(ROOT, 'ledger/head.json'),
  meta: path.join(ROOT, 'ledger/meta.json'),
  ns: path.join(ROOT, 'ledger/namespaces.jsonl'),
  docs: path.join(ROOT, 'docs'),
  theory: path.join(ROOT, 'theory'),
  readme: path.join(ROOT, 'README.md'),
};
const LEDGER_NAME = 'theorymain/ledger';

// ── 정준 직렬화와 해시 (SCH-0192) ─────────────────────────────────
// 키 정렬 · 공백 없음. 저장된 줄이 이것과 다르면 거부한다.
export function canon(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  const ks = Object.keys(v).filter((k) => v[k] !== undefined).sort();
  return '{' + ks.map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}
const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const genesisPrev = () => sha256(LEDGER_NAME);
export const rootOf = (e) =>
  sha256(canon({ seq: e.seq, at: e.at, kind: e.kind, payload: e.payload, prev: e.prev }));

// ── 어휘 ──────────────────────────────────────────────────────────
const TAGS = new Set(['DEF', 'OBS', 'THEORY', 'HYP', 'ANALOGY', 'OPEN', 'LIMIT']);
const LEVELS = new Set(['curated', 'abstracted', 'computed', 'predicted', 'asserted']);
// SCH-0101 — 수준마다 필수 칸.
const LEVEL_REQUIRES = {
  curated: ['identifier', 'read_scope'], // {db: DOI|PMID, id, citation} + 무엇을 읽었는가
  abstracted: ['basis'],
  computed: ['tool'],
  predicted: ['confidence'],
  asserted: [],
};
// SCH-0102 — 모름은 빈칸이 아니라 null 로 명시한다. 키 자체가 없으면 거부.
const REF_KNOWN_SLOTS = ['claim_checked', 'method', 'limits'];
// 확인의 깊이. 유료 장벽 때문에 abstract 에서 멈추는 일이 흔하다 —
// 그것을 fulltext 인 척 적지 않게 하는 것이 이 칸의 목적이다.
const READ_SCOPES = new Set(['bibliography', 'abstract', 'fulltext']);
// 외부 DB 스냅샷. 원본이 바뀌어도 우리가 쓴 것은 바뀌지 않는다 — 대신 해시가 어긋나면 거부한다.
const EXT_DIR = 'ledger/external';
const EVENT_KINDS = new Set([
  'claim.add', 'claim.revise', 'claim.retire',
  'term.add', 'term.revise',
  'ref.add', 'ref.promote',
  'prop.add', 'prop.revise', 'prop.retire',
  'ext.add',
  'prereg.add', 'run.add', 'prereg.judge',
]);
// 예측 판정 (MOD-09). 기준은 데이터를 보기 전에 사슬에 박힌다 — 순서가 증거다.
const PREREG_KINDS = new Set(['computational', 'empirical']);
const CRIT_OPS = new Set(['<=', '>=', '==', 'between', 'equivalent']);
// SCH-0193 — 일치·모순·가를 수 없음. SCH-0145 — 기준이 없으면 통과가 아니라 '기준 없음'.
const VERDICTS = new Set(['agree', 'contradict', 'undecidable', 'no_criterion']);
// SCH-0113 — 실행기 출력에 판결 칸이 있으면 거부한다. 판결은 판정자만 내린다.
const RUN_FORBIDDEN = ['verdict', 'pass', 'passed', 'supported', 'refuted', 'ok', 'success', 'conclusion'];
// 한 주체(분자·세포·계)의 한 속성에 대한 출처들의 태도.
// out_of_scope 는 "이 문헌을 봤지만 이 속성을 다루지 않는다" — 걸어놓고 안 받치는 것을 드러낸다.
const STANCES = new Set(['supports', 'contradicts', 'qualifies', 'out_of_scope']);
const SUBJECT_KINDS = new Set(['molecule', 'cell', 'circuit', 'organism', 'system', 'process']);
// 출처마다 반드시 있어야 하는 칸. 모르면 null 을 쓴다 — 키가 없으면 거부 (SCH-0102).
const SOURCE_KNOWN_SLOTS = ['group', 'method_class', 'value', 'organism'];
// 기준 모델은 마우스다. 사람으로 넘어갈 때 무엇이 알려져 있는지 속성마다 적는다.
const DEFAULT_MODEL = '마우스 (Mus musculus)';
const SPECIES_GAP = new Set(['measured_in_human', 'known_similar', 'known_different', 'unknown', 'not_applicable']);

// ── 보고 ──────────────────────────────────────────────────────────
class Report {
  constructor() { this.errors = []; this.warns = []; }
  err(where, rule, msg) { this.errors.push({ where, rule, msg }); }
  warn(where, rule, msg) { this.warns.push({ where, rule, msg }); }
  get ok() { return this.errors.length === 0; }
}

// ── 로그 읽기 + 사슬 검사 (규칙 13·14) ────────────────────────────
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
    const r = rootOf(e);
    if (e.root !== r) rep?.err(at, 13, 'root 가 내용과 맞지 않는다 (줄 변조)');
    if (!EVENT_KINDS.has(e.kind)) rep?.err(at, 13, `알 수 없는 사건 종류: ${e.kind}`);
    prev = e.root;
    events.push(e);
  });
  // 마지막 줄 변조는 사슬만으로는 안 잡힌다 — 따로 고정한 끝 해시로 잡는다.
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

// ── 사건 재생 → 상태 (저장하지 않고 매번 계산: SCH-0034) ──────────
export function replay(events, rep) {
  const claims = new Map(), terms = new Map(), refs = new Map(), props = new Map(), exts = new Map();
  const pregs = new Map(), runs = [];
  for (const e of events) {
    const at = `seq ${e.seq}`;
    const p = e.payload || {};
    switch (e.kind) {
      case 'claim.add':
        if (claims.has(p.id)) { rep?.err(at, 1, `명제 번호 재사용: ${p.id}`); break; }
        claims.set(p.id, { ...p, retired: false, revisions: [] });
        break;
      case 'claim.revise': {
        const c = claims.get(p.id);
        if (!c) { rep?.err(at, 20, `없는 명제를 고친다: ${p.id}`); break; }
        if (!p.why) { rep?.err(at, 20, 'revise 에 why 가 없다'); break; }
        if (typeof p.revises !== 'number') { rep?.err(at, 20, 'revise 에 revises(대상 seq) 가 없다'); break; }
        Object.assign(c, p.set || {});
        c.revisions.push({ seq: e.seq, why: p.why });
        break;
      }
      case 'claim.retire': {
        const c = claims.get(p.id);
        if (!c) { rep?.err(at, 20, `없는 명제를 철회한다: ${p.id}`); break; }
        if (!p.why) { rep?.err(at, 20, 'retire 에 why 가 없다'); break; }
        c.retired = true; c.retired_why = p.why; c.retired_at = e.at;
        break;
      }
      case 'term.add':
        if (terms.has(p.id)) { rep?.err(at, 1, `용어 번호 재사용: ${p.id}`); break; }
        terms.set(p.id, { ...p });
        break;
      case 'term.revise': {
        const t = terms.get(p.id);
        if (!t) { rep?.err(at, 20, `없는 용어를 고친다: ${p.id}`); break; }
        if (!p.why) { rep?.err(at, 20, 'revise 에 why 가 없다'); break; }
        Object.assign(t, p.set || {});
        break;
      }
      case 'ref.add':
        if (refs.has(p.id)) { rep?.err(at, 1, `문헌 번호 재사용: ${p.id}`); break; }
        refs.set(p.id, { ...p, level: p.level || 'asserted' });
        break;
      case 'prereg.add':
        if (pregs.has(p.id)) { rep?.err(at, 1, `사전등록 번호 재사용: ${p.id}`); break; }
        pregs.set(p.id, { ...p, seq: e.seq, judgements: [] });
        break;
      case 'run.add':
        runs.push({ ...p, seq: e.seq, at: e.at });
        break;
      case 'prereg.judge': {
        const pg = pregs.get(p.id);
        if (!pg) { rep?.err(at, 20, `없는 사전등록을 판정한다: ${p.id}`); break; }
        pg.judgements.push({ ...p, seq: e.seq, at: e.at });
        break;
      }
      case 'ext.add':
        if (exts.has(p.id)) { rep?.err(at, 1, `외부 스냅샷 번호 재사용: ${p.id}`); break; }
        exts.set(p.id, { ...p });
        break;
      case 'prop.add':
        if (props.has(p.id)) { rep?.err(at, 1, `속성 번호 재사용: ${p.id}`); break; }
        props.set(p.id, { ...p, retired: false, revisions: [] });
        break;
      case 'prop.revise': {
        const pr = props.get(p.id);
        if (!pr) { rep?.err(at, 20, `없는 속성을 고친다: ${p.id}`); break; }
        if (!p.why) { rep?.err(at, 20, 'revise 에 why 가 없다'); break; }
        if (typeof p.revises !== 'number') { rep?.err(at, 20, 'revise 에 revises(대상 seq) 가 없다'); break; }
        Object.assign(pr, p.set || {});
        pr.revisions.push({ seq: e.seq, why: p.why });
        break;
      }
      case 'prop.retire': {
        const pr = props.get(p.id);
        if (!pr) { rep?.err(at, 20, `없는 속성을 철회한다: ${p.id}`); break; }
        if (!p.why) { rep?.err(at, 20, 'retire 에 why 가 없다'); break; }
        pr.retired = true; pr.retired_why = p.why; pr.retired_at = e.at;
        break;
      }
      case 'ref.promote': {
        const r = refs.get(p.id);
        if (!r) { rep?.err(at, 20, `없는 문헌을 승급한다: ${p.id}`); break; }
        Object.assign(r, p.set || {}, { level: p.level });
        break;
      }
    }
  }
  return { claims, terms, refs, props, exts, pregs, runs };
}

// ── 번호 사전 (SCH-0096) ──────────────────────────────────────────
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
const idKind = (id, nss) => nss.find((n) => n.re.test(id));

// ── 검사 ──────────────────────────────────────────────────────────
function theorySourceIds() {
  const found = new Set();
  const re = /\b(P\d{2}|D\d{2}|IH\d{2}|H\d{2}|MEM\d{2}|CPL\d{2}|OP\d{2}|LC\d{2}|BR\d{2}|B\d{2}|M\d{2}|DCS\d{2}|E\d{2}|S\d{2}|Q\d{2}|VP\d{2}|VC\d{2})\b/g;
  if (!fs.existsSync(P.theory)) return found;
  for (const f of fs.readdirSync(P.theory).filter((f) => f.endsWith('.md'))) {
    const t = fs.readFileSync(path.join(P.theory, f), 'utf8');
    for (const m of t.matchAll(re)) found.add(m[1]);
  }
  return found;
}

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

export function validate(state, rep) {
  const { claims, terms, refs, props, exts, pregs, runs } = state;
  const nss = loadNamespaces(rep);
  const prose = theorySourceIds();
  const SOURCE_RE = /^(P\d{2}|D\d{2}|IH\d{2}|H\d{2}|MEM\d{2}|CPL\d{2}|OP\d{2}|LC\d{2}|BR\d{2}|B\d{2}|M\d{2}|DCS\d{2}|E\d{2}|S\d{2}|Q\d{2}|VP\d{2}|VC\d{2})$/;

  // ── 문헌: 근거 수준마다 필수 칸 (규칙 17, SCH-0101) + 모름 표식 (SCH-0102)
  for (const [id, r] of refs) {
    const at = `refs/${id}`;
    if (!idKind(id, nss)) rep.err(at, 16, '번호 사전에 없는 번호 모양');
    if (!LEVELS.has(r.level)) { rep.err(at, 17, `알 수 없는 근거 수준: ${r.level}`); continue; }
    for (const k of LEVEL_REQUIRES[r.level]) {
      if (r[k] === undefined || r[k] === null || r[k] === '') rep.err(at, 17, `근거 수준 ${r.level} 에는 ${k} 가 필수다`);
    }
    if (r.level === 'curated') {
      const idf = r.identifier || {};
      if (!['DOI', 'PMID'].includes(idf.db)) rep.err(at, 17, 'curated 에는 DOI 또는 PMID 가 필요하다');
      if (!idf.id || !idf.citation) rep.err(at, 17, 'curated 에는 식별자와 citation 이 모두 필요하다');
    }
    if (r.level === 'predicted' && !(r.confidence >= 0 && r.confidence <= 1)) rep.err(at, 17, 'confidence 는 0–1');
    if (r.read_scope !== undefined && r.read_scope !== null && !READ_SCOPES.has(r.read_scope))
      rep.err(at, 17, `알 수 없는 read_scope: ${r.read_scope} (bibliography|abstract|fulltext)`);
    // 초록만 읽고 저자의 한계를 적었다면 그 출처가 의심스럽다.
    if (r.read_scope === 'bibliography' && (r.claim_checked || r.limits))
      rep.err(at, 17, 'read_scope 가 bibliography 인데 내용(claim_checked/limits)이 적혀 있다');
    // 읽었다고 적었으면 읽은 내용이 있어야 한다. 빈 승급 차단.
    if ((r.read_scope === 'abstract' || r.read_scope === 'fulltext') && !String(r.claim_checked ?? '').trim())
      rep.err(at, 17, `read_scope 가 ${r.read_scope} 인데 claim_checked 가 비었다 — 읽었다면 그 문헌이 무엇을 주장하는지 적는다`);
    for (const k of REF_KNOWN_SLOTS) {
      if (!(k in r)) rep.err(at, 19, `모름 칸 ${k} 가 아예 없다 — 모르면 null 로 명시한다`);
    }
  }

  // ── 외부 스냅샷 (규칙 31) — 동결한 바이트가 그대로인가
  const extIds = new Map();   // 외부 번호 → 스냅샷 번호
  for (const [id, x] of exts) {
    const at = `ext/${id}`;
    if (!idKind(id, nss)) rep.err(at, 16, '번호 사전에 없는 번호 모양');
    for (const k of ['repo', 'commit', 'path', 'sha256'])
      if (!String(x[k] ?? '').trim()) rep.err(at, 31, `${k} 가 비었다`);
    if (!/^[0-9a-f]{40}$/.test(String(x.commit ?? ''))) rep.err(at, 31, `commit 이 40자리 해시가 아니다: ${x.commit}`);
    const full = path.join(ROOT, x.path || '');
    if (!x.path || !fs.existsSync(full)) { rep.err(at, 31, `스냅샷 파일이 없다: ${x.path}`); continue; }
    const got = sha256(fs.readFileSync(full, 'utf8').replace(/\n$/, ''));
    if (got !== x.sha256) { rep.err(at, 31, `스냅샷이 바뀌었다 — 기록 ${String(x.sha256).slice(0, 12)}… 실제 ${got.slice(0, 12)}…`); continue; }
    let snap;
    try { snap = JSON.parse(fs.readFileSync(full, 'utf8')); }
    catch { rep.err(at, 31, '스냅샷이 JSON 이 아니다'); continue; }
    if (snap.source?.commit !== x.commit) rep.err(at, 31, `스냅샷 안의 commit 이 사건과 다르다: ${snap.source?.commit}`);
    for (const bucket of ['senses', 'terms', 'steps', 'observations', 'values', 'limitations'])
      for (const k of Object.keys(snap[bucket] || {})) extIds.set(k, { ext: id, bucket, rec: snap[bucket][k] });
    if (!extIds.size) rep.err(at, 31, '스냅샷이 비었다');
  }
  // 동결한 번호의 종. 정의항 자체에는 종이 없으므로 그 정의항에 달린 값·관찰까지 따라간다.
  const speciesOnSense = new Map();
  for (const [, e] of extIds) {
    const sp = e.rec?.context?.species ?? e.rec?.condition?.species;
    if (!sp) continue;
    const on = e.rec?.subject ?? String(e.rec?.observable?.target ?? '').split('/')[0];
    if (on) { const set = speciesOnSense.get(on) || new Set(); set.add(sp); speciesOnSense.set(on, set); }
  }
  const extSpecies = (k) => {
    const e = extIds.get(k); if (!e) return null;
    const own = e.rec?.condition?.species ?? e.rec?.context?.species;
    if (own) return own;
    const s2 = speciesOnSense.get(k);
    return s2 ? [...s2].join('/') : null;
  };

  // ── 속성: 한 주체의 한 특성에 걸린 출처 묶음 (규칙 22–26)
  for (const [id, pr] of props) {
    const at = `props/${id}`;
    if (!idKind(id, nss)) rep.err(at, 16, '번호 사전에 없는 번호 모양');
    if (!String(pr.property ?? '').trim()) rep.err(at, 22, 'property 가 비었다 — 무엇에 대한 주장인지 적는다');
    const subj = pr.subject || {};
    if (!SUBJECT_KINDS.has(subj.kind)) rep.err(at, 22, `알 수 없는 subject.kind: ${subj.kind}`);
    if (!String(subj.name ?? '').trim()) rep.err(at, 22, 'subject.name 이 비었다');
    if (!('term' in subj)) rep.err(at, 22, 'subject.term 키가 없다 — 용어 번호가 없으면 null 로 명시한다');
    if (subj.term != null && !terms.has(subj.term) && !idKind(subj.term, nss))
      rep.err(at, 22, `subject.term 이 번호 사전에도 용어에도 없다: ${subj.term}`);
    // 외부 DB 번호로 결합했다면 동결한 스냅샷 안에 있어야 한다 (규칙 32)
    const extBound = [subj.term, ...(pr.bio || [])].filter((k) => k != null && /^[DTSOVL]\d{6}$/.test(String(k)));
    for (const k of extBound)
      if (!extIds.has(k)) rep.err(at, 32, `동결한 스냅샷에 없는 외부 번호로 결합한다: ${k} — 발췌에 넣고 다시 동결해야 한다`);

    const src = pr.sources;
    if (!Array.isArray(src) || !src.length) { rep.err(at, 22, 'sources 가 비었다'); continue; }

    const seen = new Set();
    src.forEach((x, i) => {
      const w = `${at}[${i}]`;
      if (!x || typeof x !== 'object') { rep.err(w, 23, '출처가 객체가 아니다'); return; }
      if (!refs.has(x.ref)) rep.err(w, 23, `없는 문헌을 가리킨다: ${x.ref}`);
      if (seen.has(x.ref)) rep.err(w, 23, `같은 문헌을 두 번 센다: ${x.ref} — 출처 수를 부풀린다`);
      seen.add(x.ref);
      if (!STANCES.has(x.stance)) rep.err(w, 23, `알 수 없는 stance: ${x.stance}`);
      if (!String(x.shows ?? '').trim()) rep.err(w, 23, 'shows 가 없다');
      if (!String(x.does_not_show ?? '').trim()) rep.err(w, 23, 'does_not_show 가 없다 (과잉주장 차단)');
      for (const k of SOURCE_KNOWN_SLOTS)
        if (!(k in x)) rep.err(w, 23, `모름 칸 ${k} 가 아예 없다 — 모르면 null 로 명시한다`);
      const v = x.value;
      if (v != null) {
        if (typeof v !== 'object') rep.err(w, 24, 'value 는 객체이거나 null 이다');
        else {
          if (!String(v.unit ?? '').trim()) rep.err(w, 24, 'value 에 unit 이 없다');
          const lo = v.low ?? v.point, hi = v.high ?? v.point;
          if (typeof lo !== 'number' || typeof hi !== 'number') rep.err(w, 24, 'value 에 point 또는 low/high 숫자가 필요하다');
          else if (lo > hi) rep.err(w, 24, `value 의 low 가 high 보다 크다: ${lo} > ${hi}`);
        }
      }
    });

    // 종 간극 (규칙 30) — 기준 모델에서 본 것을 사람으로 옮길 때 무엇이 알려져 있는가
    const gap = pr.species_gap;
    if (gap === undefined) rep.err(at, 30, 'species_gap 키가 없다 — 기준 모델에서 사람으로 넘어갈 때 무엇이 알려져 있는지 적는다');
    else if (gap === null) rep.err(at, 30, 'species_gap 은 null 이 될 수 없다 — 모르면 {to_human:"unknown"} 으로 적는다');
    else if (!SPECIES_GAP.has(gap.to_human)) rep.err(at, 30, `알 수 없는 species_gap.to_human: ${gap.to_human}`);
    else {
      if (!('why' in gap)) rep.err(at, 30, 'species_gap.why 키가 없다 — 모르면 null');
      if (!('refs' in gap)) rep.err(at, 30, 'species_gap.refs 키가 없다 — 없으면 []');
      for (const rr of gap.refs || []) if (!refs.has(rr)) rep.err(at, 30, `species_gap.refs 가 없는 문헌을 가리킨다: ${rr}`);
      if (gap.to_human !== 'unknown' && gap.to_human !== 'not_applicable' && !String(gap.why ?? '').trim())
        rep.err(at, 30, `species_gap.to_human 이 ${gap.to_human} 인데 why 가 비었다 — 근거 없이 단정하지 않는다`);
      if (gap.to_human === 'unknown') rep.warn(at, 30, '사람과의 간극이 아직 모름이다');
    }

    // 사람 파라미터에 결합해놓고 사람과의 간극은 모른다고 적을 수 없다 (규칙 33)
    for (const k of extBound) {
      const sp = extSpecies(k);
      if (sp && gap && gap.to_human === 'unknown')
        rep.err(at, 33, `${k} 에 달린 외부 자료는 종 ${sp} 로 기록되어 있는데 species_gap 이 unknown 이다 — 결합했으면 간극을 적는다`);
    }

    const e = propEvidence(pr, refs);
    const notes = String(pr.notes ?? '');
    const orgs = new Set((pr.sources || []).filter((x) => x.stance !== 'out_of_scope')
      .map((x) => x.organism).filter((o) => o != null && o !== ''));
    if (orgs.size === 1 && !/사람|인간|human/i.test([...orgs][0]) && gap && gap.to_human === 'measured_in_human')
      rep.err(at, 30, `출처의 종이 ${[...orgs][0]} 하나뿐인데 species_gap 이 measured_in_human 이다`);
    // 출처끼리 어긋나는데 아무 말도 없는 것이 가장 위험하다. 침묵을 거부한다.
    if (e.conflicts.length && !notes.trim())
      rep.err(at, 25, `수치가 어긋난다 (${e.conflicts.map((c) => c.join(' vs ').replace(' vs ', '/')).join(', ')}) — notes 에 어떻게 볼 것인지 적는다`);
    // 단위가 달라 비교가 안 되면 왜 안 되는지 적어야 한다. 환산한 척 넘어가는 것을 막는다.
    if (e.incomparable.length && !notes.trim())
      rep.err(at, 29, `수치의 단위가 서로 달라 비교되지 않는다 (${e.incomparable.map((c) => `${c[0]}/${c[1]}`).join(', ')}) — notes 에 왜 비교할 수 없는지 적는다`);
    if (e.stances.contradicts && !notes.trim())
      rep.err(at, 26, '출처 중 반대하는 것이 있는데 notes 가 비었다 — 어느 쪽을 어떤 이유로 보는지 적는다');
    if (e.n_effective === 1)
      rep.warn(at, 28, '출처가 하나다 — 다중출처가 아니다');
    else if (e.independent_min <= 1)
      rep.warn(at, 28, `출처는 ${e.n_effective}개지만 독립 집단은 ${e.independent_min}–${e.independent_max}개다 — 같은 연구실일 수 있다`);
    if (e.n_effective > 1 && e.methods.length <= 1)
      rep.warn(at, 28, '출처가 여럿인데 방법 종류가 하나다 — 같은 방법의 공통 오차는 재현으로 걸러지지 않는다');
  }

  // ── 예측 판정 (규칙 34–37, MOD-09)
  const runBySeq = new Map(runs.map((r) => [r.seq, r]));
  for (const r of runs) {
    const at = `run/seq ${r.seq}`;
    if (!pregs.has(r.prereg)) { rep.err(at, 35, `없는 사전등록을 가리킨다: ${r.prereg}`); continue; }
    const pg = pregs.get(r.prereg);
    if (r.seq <= pg.seq) rep.err(at, 35, `실행이 사전등록보다 앞선다 — 기준은 데이터를 보기 전에 박혀야 한다`);
    // SCH-0113 — 실행기 출력에 판결 칸 금지
    for (const k of RUN_FORBIDDEN)
      if (k in r || (r.output && typeof r.output === 'object' && k in r.output))
        rep.err(at, 35, `실행기 출력에 판결 칸 '${k}' 가 있다 — 판결은 판정자만 내린다 (SCH-0113)`);
    for (const k of ['engine', 'input_sha256'])
      if (!String(r[k] ?? '').trim()) rep.err(at, 35, `${k} 가 비었다`);
    if (!r.output || typeof r.output !== 'object') rep.err(at, 35, 'output 이 객체가 아니다');
    // 실행 입력이 동결한 스냅샷과 같은가
    if (r.input_sha256 && ![...exts.values()].some((x) => x.sha256 === r.input_sha256))
      rep.err(at, 35, `input_sha256 이 어느 동결 스냅샷과도 맞지 않는다: ${String(r.input_sha256).slice(0, 12)}…`);
  }

  for (const [id, pg] of pregs) {
    const at = `prereg/${id}`;
    if (!idKind(id, nss)) rep.err(at, 16, '번호 사전에 없는 번호 모양');
    if (!PREREG_KINDS.has(pg.kind)) rep.err(at, 34, `알 수 없는 kind: ${pg.kind}`);
    if (!String(pg.question ?? '').trim()) rep.err(at, 34, 'question 이 비었다');
    // SCH-0032 — 예측자는 검증용 관찰을 보면 안 된다. 실제로 가려졌는지를 사실대로 적는다.
    const bl = pg.blind;
    if (bl == null || typeof bl !== 'object') rep.err(at, 34, 'blind 키가 없다 — 예측자가 관찰을 못 보았는지 사실대로 적는다 (SCH-0032)');
    else {
      if (typeof bl.achieved !== 'boolean') rep.err(at, 34, 'blind.achieved 가 참/거짓이 아니다');
      if (bl.achieved === false && !String(bl.why ?? '').trim())
        rep.err(at, 34, 'blind.achieved 가 거짓인데 why 가 비었다 — 왜 가려지지 않았는지 적는다');
    }
    if (!(claims.has(pg.target) || props.has(pg.target))) rep.err(at, 34, `target 이 없는 명제·속성이다: ${pg.target}`);
    if (!('criteria' in pg)) rep.err(at, 34, 'criteria 키가 없다 — 기준이 없으면 null 로 명시한다');
    const cr = pg.criteria;
    if (cr != null) {
      if (!String(cr.metric ?? '').trim()) rep.err(at, 34, 'criteria.metric 이 비었다');
      if (!CRIT_OPS.has(cr.op)) rep.err(at, 34, `알 수 없는 criteria.op: ${cr.op}`);
      if (!String(cr.unit ?? '').trim()) rep.err(at, 34, 'criteria.unit 이 비었다');
      if (cr.op === 'equivalent' && typeof cr.margin !== 'number')
        rep.err(at, 34, "op 가 equivalent 인데 margin 이 없다 — '차이 없음' 은 기각 실패가 아니라 동등성 여유로만 주장한다 (SCH-0193)");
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
      // 가려지지 않은 예측의 판정은 검증이 아니라 탐색이다. 그렇게 적어야 한다.
      if (pg.blind?.achieved === false && j.exploratory !== true)
        rep.err(jat, 36, 'blind.achieved 가 거짓인 사전등록의 판정에는 exploratory: true 가 있어야 한다 — 이것은 검증이 아니다');
      if (pg.blind?.achieved === true && j.exploratory === true)
        rep.err(jat, 36, 'blind.achieved 가 참인데 판정을 exploratory 로 적었다');
      const run = runBySeq.get(j.run);
      if (typeof j.run !== 'number' || !run) { rep.err(jat, 36, `run (실행 seq) 이 없거나 가리키는 실행이 없다: ${j.run}`); continue; }
      if (run.prereg !== id) rep.err(jat, 36, `다른 사전등록의 실행을 판정한다: ${run.prereg}`);
      if (j.seq <= run.seq) rep.err(jat, 36, '판정이 실행보다 앞선다');
      // 핵심 — 기준과 관측에서 다시 센 판정과 다르면 거부한다
      const observed = cr == null ? null : run.output?.[cr.metric];
      const recomputed = judgeOf(cr, observed);
      if (recomputed !== j.verdict)
        rep.err(jat, 37, `적은 판정 '${j.verdict}' 이 기준에서 다시 센 '${recomputed}' 과 다르다 (관측 ${cr?.metric}=${observed})`);
    }
    if (!pg.judgements.length) rep.warn(at, 34, '아직 판정되지 않았다 (열린 사전등록)');
  }

  // ── 용어
  for (const [id, t] of terms) {
    const at = `terms/${id}`;
    if (!idKind(id, nss)) rep.err(at, 16, '번호 사전에 없는 번호 모양');
    for (const k of ['term', 'definition', 'kind', 'not']) {
      if (!String(t[k] ?? '').trim()) rep.err(at, 1, `${k} 가 비었다`);
    }
    if (!['operational', 'borrowed', 'contested'].includes(t.kind)) rep.err(at, 1, `알 수 없는 kind: ${t.kind}`);
    if (t.kind === 'borrowed' && !t.borrowed_from) rep.err(at, 2, 'kind 가 borrowed 인데 borrowed_from 이 없다');
    if (t.borrowed_from && !refs.has(t.borrowed_from)) rep.err(at, 2, `없는 문헌을 가리킨다: ${t.borrowed_from}`);
  }

  // ── 명제
  const graph = new Map();
  const dependedOn = new Set();
  for (const [id, c] of claims) {
    const at = `claims/${id}`;
    if (!idKind(id, nss)) rep.err(at, 16, '번호 사전에 없는 번호 모양');
    const text = String(c.text ?? '').trim();
    if (!text) rep.err(at, 1, 'text 가 비었다');
    const tags = Array.isArray(c.tag) ? c.tag : c.tag ? [c.tag] : [];
    if (!tags.length) rep.err(at, 1, 'tag 가 비었다');
    for (const t of tags) if (!TAGS.has(t)) rep.err(at, 1, `알 수 없는 태그: ${t}`);
    if ('status' in c) rep.err(at, 7, 'status 는 저장하지 않는다 — 근거에서 계산한다 (SCH-0034)');

    for (const tid of c.terms || []) if (!terms.has(tid)) rep.err(at, 2, `없는 용어를 가리킨다: ${tid}`);
    for (const pid of c.props || []) {
      if (!props.has(pid)) { rep.err(at, 27, `없는 속성을 가리킨다: ${pid}`); continue; }
      const pr = props.get(pid);
      if (pr.retired && !c.retired) rep.warn(at, 27, `철회된 속성을 가리킨다: ${pid}`);
      const pe = propEvidence(pr, refs);
      if ((pe.verdict === 'contested' || pe.verdict === 'value-conflict') && !/대립|경합|엇갈|논쟁|상충|수정|반박|재검토/.test(`${text} ${c.notes || ''}`))
        rep.warn(at, 27, `${pid} 는 ${pe.verdict} 인데 명제가 그 대립을 언급하지 않는다`);
    }
    const prem = (c.premises || []).filter((p) => {
      if (!claims.has(p)) { rep.err(at, 2, `없는 명제를 전제로 가리킨다: ${p}`); return false; }
      dependedOn.add(p); return true;
    });
    graph.set(id, prem);
    for (const p of prem) if (claims.get(p).retired && !c.retired) rep.warn(at, 21, `철회된 명제를 전제로 쓴다: ${p}`);

    const ev = c.evidence || [];
    ev.forEach((e, i) => {
      if (!e || typeof e !== 'object') { rep.err(at, 2, `evidence[${i}] 가 객체가 아니다`); return; }
      if (!refs.has(e.ref)) rep.err(at, 2, `evidence[${i}] 가 없는 문헌을 가리킨다: ${e.ref}`);
      if (!String(e.shows ?? '').trim()) rep.err(at, 2, `evidence[${i}] 에 shows 가 없다`);
      if (!String(e.does_not_show ?? '').trim()) rep.err(at, 2, `evidence[${i}] 에 does_not_show 가 없다 (과잉주장 차단)`);
    });

    if (tags.includes('HYP') && !String(c.falsifier ?? '').trim())
      rep.err(at, 4, 'tag 가 HYP 인데 falsifier 가 없다 — 쓸 수 없으면 OPEN 으로 둔다');
    if ((tags.includes('OBS') || tags.includes('THEORY')) && ev.length === 0)
      rep.err(at, 5, 'tag 가 OBS/THEORY 인데 evidence 가 비었다');
    if (tags.includes('OBS') && !String(c.scope?.organism ?? '').trim())
      rep.err(at, 8, 'tag 가 OBS 인데 scope.organism 이 비었다');
    if (tags.includes('ANALOGY') && !`${text} ${c.notes || ''}`.includes('상동'))
      rep.err(at, 9, 'tag 가 ANALOGY 인데 상동성 부인 문구가 없다');

    if (text.includes(' 그리고 ') || text.includes(';')) rep.warn(at, 6, "text 가 두 명제로 보인다");
    for (const [tid, t] of terms) {
      if (t.term && text.includes(t.term) && !(c.terms || []).includes(tid))
        rep.warn(at, 11, `text 에 '${t.term}' 를 쓰면서 terms 에 ${tid} 를 선언하지 않았다`);
    }
    if (c.source != null) {
      if (!SOURCE_RE.test(String(c.source))) rep.warn(at, 12, `source ID 형식이 아니다: ${c.source}`);
      else if (!prose.has(c.source)) rep.warn(at, 12, `source ${c.source} 를 theory/*.md 에서 찾을 수 없다`);
    }
    if (!String(c.anchor ?? '').trim()) rep.warn(at, 12, 'anchor 가 비었다');
  }

  const cyc = cycleIn(graph);
  if (cyc) rep.err('claims', 3, '전제 그래프에 순환: ' + cyc.join(' -> '));

  for (const [id, c] of claims)
    if (!(c.premises || []).length && !dependedOn.has(id)) rep.warn(id, 10, '고아 명제 (전제도 없고 아무도 전제로 쓰지 않음)');

  // ── 카운터: 줄지 않고, 쓰인 최대 번호보다 커야 한다 (규칙 15, SCH-0003)
  if (fs.existsSync(P.meta)) {
    const meta = JSON.parse(fs.readFileSync(P.meta, 'utf8'));
    const maxOf = (m, re) => [...m.keys()].reduce((a, k) => Math.max(a, Number(String(k).match(re)?.[1] ?? 0)), 0);
    const used = {
      CLM: maxOf(claims, /^CLM-(\d+)$/),
      TERMD: maxOf(terms, /^D(\d{2})$/),
      TERMT: maxOf(terms, /^T(\d{2})$/),
      REF: maxOf(refs, /^R(\d+)$/),
      PROP: maxOf(props, /^PROP-(\d+)$/),
    };
    for (const [k, v] of Object.entries(used)) {
      if (k === 'PROP' && v === 0 && meta.next?.PROP === undefined) continue;
      const next = meta.next?.[k];
      if (typeof next !== 'number') rep.err('meta.json', 15, `카운터 next.${k} 가 없다`);
      else if (next <= v) rep.err('meta.json', 15, `카운터 next.${k}=${next} 가 쓰인 최대 번호 ${v} 보다 크지 않다`);
    }
  } else rep.err('meta.json', 15, '카운터 파일이 없다');

  return state;
}

// ── 계산되는 상태 (저장하지 않음) ─────────────────────────────────
export function claimEvidence(c, refs) {
  const lv = (c.evidence || []).map((e) => refs.get(e.ref)?.level).filter(Boolean);
  const counts = {};
  for (const l of lv) counts[l] = (counts[l] || 0) + 1;
  let verdict;
  if (c.retired) verdict = 'retired';
  else if (!lv.length) verdict = 'no-evidence';
  else if (lv.every((l) => l === 'curated')) verdict = 'refs:all-curated';
  else if (lv.some((l) => l === 'curated')) verdict = 'refs:part-curated';
  else verdict = 'refs:unverified';
  return { n: lv.length, counts, verdict };
}

// 한 속성의 출처들을 합산한다. 저장하지 않고 매번 계산 (SCH-0034).
// 핵심은 개수가 아니라 독립성이다. 한 연구실에서 나온 논문 세 편은 출처 세 개가 아니다.
export function propEvidence(pr, refs) {
  const all = pr.sources || [];
  const eff = all.filter((s) => s.stance !== 'out_of_scope');
  const stances = {};
  for (const s of all) stances[s.stance] = (stances[s.stance] || 0) + 1;

  const known = new Set(eff.map((s) => s.group).filter((g) => g != null && g !== ''));
  const unknown = eff.filter((s) => s.group == null || s.group === '').length;
  // 모르는 집단은 이미 아는 집단 중 하나일 수도, 전부 다를 수도 있다. 구간으로 적는다.
  const independent_min = known.size || (unknown ? 1 : 0);
  const independent_max = known.size + unknown;

  const methods = new Set(eff.map((s) => s.method_class).filter((m) => m != null && m !== ''));

  // 수치 구간이 서로 어긋나는가 — 기계적으로 잡히는 모순
  const iv = [];
  for (const s of eff) {
    const v = s.value;
    if (!v) continue;
    const lo = v.low ?? v.point, hi = v.high ?? v.point;
    if (typeof lo === 'number' && typeof hi === 'number') iv.push({ ref: s.ref, lo, hi, unit: v.unit });
  }
  // 어긋남과 비교 불가는 다르다. 단위가 다른 두 수치는 모순이 아니라 비교가 안 되는 것이다.
  const conflicts = [], incomparable = [];
  for (let i = 0; i < iv.length; i++) for (let j = i + 1; j < iv.length; j++) {
    const a = iv[i], b = iv[j];
    if (a.unit !== b.unit) { incomparable.push([a.ref, b.ref, `단위가 다르다 (${a.unit} / ${b.unit})`]); continue; }
    if (a.hi < b.lo || b.hi < a.lo) conflicts.push([a.ref, b.ref, '구간이 겹치지 않는다']);
  }

  // 수준: 받치는 문헌이 전부 curated 인가
  const levels = eff.map((s) => refs.get(s.ref)?.level).filter(Boolean);
  const refLevel = !levels.length ? 'refs:none'
    : levels.every((l) => l === 'curated') ? 'refs:all-curated'
    : levels.some((l) => l === 'curated') ? 'refs:part-curated' : 'refs:unverified';

  let verdict;
  if (pr.retired) verdict = 'retired';
  else if (!eff.length) verdict = 'no-source';
  else if (conflicts.length) verdict = 'value-conflict';
  else if (stances.contradicts) verdict = 'contested';
  else if (eff.length === 1) verdict = 'single-source';
  else if (independent_min <= 1) verdict = 'single-group';
  else verdict = 'converging';

  const organisms = [...new Set(eff.map((s) => s.organism).filter((o) => o != null && o !== ''))];
  return { n: all.length, n_effective: eff.length, stances, independent_min, independent_max,
           methods: [...methods], organisms, conflicts, incomparable, refLevel, verdict };
}

// 기준과 관측에서 판정을 다시 센다. 판정자가 적은 verdict 와 다르면 검사기가 거부한다 (MOD-09).
export function judgeOf(criteria, observed) {
  if (criteria == null) return 'no_criterion';              // SCH-0145
  if (typeof observed !== 'number' || !Number.isFinite(observed)) return 'undecidable';
  const { op, threshold, low, high, margin } = criteria;
  switch (op) {
    case '<=': return observed <= threshold ? 'agree' : 'contradict';
    case '>=': return observed >= threshold ? 'agree' : 'contradict';
    case '==': return observed === threshold ? 'agree' : 'contradict';
    case 'between':
      if (typeof low !== 'number' || typeof high !== 'number') return 'undecidable';
      return observed >= low && observed <= high ? 'agree' : 'contradict';
    // SCH-0193 — '차이 없음' 은 기각 실패가 아니라 동등성 여유로만 주장할 수 있다
    case 'equivalent':
      if (typeof margin !== 'number') return 'undecidable';
      return Math.abs(observed - threshold) <= margin ? 'agree' : 'contradict';
    default: return 'undecidable';
  }
}

// ── 생성 문서 (SCH-0046 — 시각·난수 금지, 같은 원본이면 같은 바이트) ──
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const anchor = (id) => `#${id.toLowerCase()}`;

function genClaims(state) {
  const { claims, refs } = state;
  const L = ['# 명제 (생성물)', '',
    '> 생성물이다 — 원본은 `ledger/log.jsonl`. 손으로 고치지 않는다.',
    '> 상태는 저장하지 않고 근거 수준에서 계산한다 (SCH-0034).', ''];
  L.push('| 명제 | 태그 | 근거 | 전제 | 반증조건 |', '|---|---|---|---|---|');
  for (const id of [...claims.keys()].sort()) {
    const c = claims.get(id), e = claimEvidence(c, refs);
    L.push(`| [${id}](${anchor(id)})${c.retired ? ' ~~철회~~' : ''} | ${(c.tag || []).join(' ')} | ${e.verdict} (${e.n}) | ${(c.premises || []).length} | ${c.falsifier ? '있음' : '—'} |`);
  }
  L.push('', '---', '');
  for (const id of [...claims.keys()].sort()) {
    const c = claims.get(id), e = claimEvidence(c, refs);
    L.push(`## ${id}`, '');
    if (c.retired) L.push(`**철회됨** — ${c.retired_why}`, '');
    L.push(`${c.text}`, '');
    L.push(`- 태그: ${(c.tag || []).join(' · ')}`);
    L.push(`- 문헌 수준(계산): **${e.verdict}** — ${Object.entries(e.counts).map(([k, v]) => `${k} ${v}`).join(' · ') || '없음'}. 이것은 문헌의 식별자 수준이지 이 명제가 지지된다는 뜻이 아니다. 무엇이 받쳐지고 무엇이 안 받쳐지는지는 아래 \`보여주지 않음\` 을 읽을 것.`);
    if (c.source) L.push(`- 산문 출처: ${c.source} · \`${c.anchor || ''}\``);
    if ((c.terms || []).length) L.push(`- 용어: ${c.terms.join(' · ')}`);
    if ((c.premises || []).length) L.push(`- 전제: ${c.premises.map((p) => `[${p}](${anchor(p)})`).join(' · ')}`);
    for (const ev of c.evidence || []) {
      const r = refs.get(ev.ref);
      L.push(`- 근거 ${ev.ref} *(${r?.level})*`);
      L.push(`    - 보여줌: ${ev.shows}`);
      L.push(`    - 보여주지 않음: ${ev.does_not_show}`);
    }
    if (c.falsifier) L.push(`- 반증 조건: ${c.falsifier}`);
    const sc = c.scope || {};
    if (Object.values(sc).some(Boolean)) L.push(`- 범위: 종 ${sc.organism || '—'} · 시간척도 ${sc.timescale || '—'} · 측정 ${sc.measurement || '—'}`);
    for (const a of c.alternatives || []) L.push(`- 대안 설명: ${a}`);
    if (c.notes) L.push(`- 메모: ${c.notes}`);
    for (const r of c.revisions || []) L.push(`- 고침(seq ${r.seq}): ${r.why}`);
    L.push('');
  }
  return L.join('\n');
}

function genTerms(state) {
  const { terms } = state;
  const L = ['# 용어 (생성물)', '', '> 원본은 `ledger/log.jsonl`. 손으로 고치지 않는다.',
    '> 명제가 쓰는 모든 비자명 용어는 여기 있어야 한다 — 그것이 단어 단위 근거다.', '',
    '| 번호 | 용어 | 종류 | 무엇이 아닌가 |', '|---|---|---|---|'];
  for (const id of [...terms.keys()].sort()) {
    const t = terms.get(id);
    L.push(`| ${id} | ${esc(t.term)} | ${t.kind} | ${esc(t.not)} |`);
  }
  L.push('', '---', '');
  for (const id of [...terms.keys()].sort()) {
    const t = terms.get(id);
    L.push(`## ${id} · ${t.term}`, '', t.definition, '',
      `- 종류: ${t.kind}${t.borrowed_from ? ` (${t.borrowed_from})` : ''}`,
      `- **아님**: ${t.not}`,
      `- 측정: ${t.measured_by || '—'}`,
      `- 산문 위치: \`${t.source || '—'}\``, '');
  }
  return L.join('\n');
}

function genRefs(state) {
  const { refs, claims } = state;
  const cited = new Map();
  for (const [cid, c] of claims) for (const e of c.evidence || []) {
    if (!cited.has(e.ref)) cited.set(e.ref, []);
    cited.get(e.ref).push(cid);
  }
  const L = ['# 문헌 (생성물)', '', '> 원본은 `ledger/log.jsonl`. 손으로 고치지 않는다.',
    '> `asserted` 는 원문 미확인이다. 원문을 열어 확인한 것만 `curated` 로 올린다 (SCH-0101).',
    '> 모르는 칸은 비우지 않고 `null` 로 둔다 (SCH-0102).', '',
    '| 번호 | 수준 | 인용됨 | 제목 |', '|---|---|---|---|'];
  const key = (id) => Number(id.replace(/\D/g, ''));
  for (const id of [...refs.keys()].sort((a, b) => key(a) - key(b))) {
    const r = refs.get(id);
    L.push(`| ${id} | ${r.level} | ${(cited.get(id) || []).length} | ${esc(r.title)} |`);
  }
  return L.join('\n');
}

function genStatus(state) {
  const { claims, terms, refs } = state;
  const live = [...claims.values()].filter((c) => !c.retired);
  const byTag = {};
  for (const c of live) for (const t of c.tag || []) byTag[t] = (byTag[t] || 0) + 1;
  const byVerdict = {};
  for (const c of live) { const v = claimEvidence(c, refs).verdict; byVerdict[v] = (byVerdict[v] || 0) + 1; }
  const byLevel = {};
  for (const r of refs.values()) byLevel[r.level] = (byLevel[r.level] || 0) + 1;
  const citedRefs = new Set();
  for (const c of claims.values()) for (const e of c.evidence || []) citedRefs.add(e.ref);
  const unknownSlots = [...refs.values()].reduce((a, r) => a + REF_KNOWN_SLOTS.filter((k) => r[k] === null).length, 0);
  const L = ['# 상태 (생성물)', '', '> 모든 숫자는 `ledger/log.jsonl` 에서 직접 셈. 손으로 고치지 않는다.', '',
    '| 항목 | 값 |', '|---|---|',
    `| 명제 (살아 있음) | ${live.length} |`,
    `| 명제 (철회) | ${claims.size - live.length} |`,
    `| 용어 | ${terms.size} |`,
    `| 문헌 | ${refs.size} |`,
    `| 문헌 중 인용됨 | ${citedRefs.size} |`,
    `| 모름(null)으로 명시된 칸 | ${unknownSlots} |`, '',
    '## 태그', '', '| 태그 | 수 |', '|---|---|'];
  for (const k of Object.keys(byTag).sort()) L.push(`| ${k} | ${byTag[k]} |`);
  L.push('', '## 근거 판정 (계산값)', '', '| 판정 | 수 |', '|---|---|');
  for (const k of Object.keys(byVerdict).sort()) L.push(`| ${k} | ${byVerdict[k]} |`);
  L.push('', '## 문헌 근거 수준', '', '| 수준 | 수 |', '|---|---|');
  for (const k of Object.keys(byLevel).sort()) L.push(`| ${k} | ${byLevel[k]} |`);
  const byScope = {};
  for (const r of refs.values()) if (r.read_scope) byScope[r.read_scope] = (byScope[r.read_scope] || 0) + 1;
  if (Object.keys(byScope).length) {
    L.push('', '## 읽은 범위 (확인의 깊이)', '', '| 범위 | 수 |', '|---|---|');
    for (const k of Object.keys(byScope).sort()) L.push(`| ${k} | ${byScope[k]} |`);
  }
  L.push('', '## 비어 있는 곳', '');
  const noEv = live.filter((c) => !(c.evidence || []).length).map((c) => c.id ?? '').filter(Boolean);
  const noEvIds = [...claims.entries()].filter(([, c]) => !c.retired && !(c.evidence || []).length).map(([i]) => i);
  L.push(`- 근거 문헌이 없는 명제: ${noEvIds.length}${noEvIds.length ? ' — ' + noEvIds.join(', ') : ''}`);
  L.push(`- 식별자 해결된 문헌(curated): ${byLevel.curated || 0} / ${refs.size}`);
  void noEv;
  return L.join('\n');
}

function genProps(state) {
  const { props, refs, claims } = state;
  const L = ['# 속성 — 한 주체의 한 특성에 걸린 출처들 (생성물)', '',
    '이 문서는 `ledger/log.jsonl` 에서 생성된다. 손으로 고치지 않는다.', '',
    '`독립 집단`은 구간이다. 집단을 모르는 출처는 이미 아는 집단 중 하나일 수도, 전부 다를 수도 있다.',
    '**출처 수가 아니라 독립 집단 수가 재현의 단위다.**', ''];
  if (!props.size) { L.push('_아직 없다._'); return L.join('\n'); }
  L.push(`기준 모델은 **${DEFAULT_MODEL}** 이다. 사람으로 넘어갈 때 무엇이 알려져 있는지는`,
    '속성마다 `species_gap` 이 적는다. 적지 않으면 검사기가 거부한다.', '',
    '| 번호 | 주체 | 속성 | 출처 | 독립 집단 | 방법 종류 | 종 | 사람과의 간극 | 판정 |', '|---|---|---|---|---|---|---|---|---|');
  for (const id of [...props.keys()].sort()) {
    const pr = props.get(id), e = propEvidence(pr, refs);
    L.push(`| [${id}](${anchor(id)})${pr.retired ? ' ~~철회~~' : ''} | ${esc(pr.subject?.name)} | ${esc(pr.property)} | ${e.n_effective}${e.n > e.n_effective ? ` (+${e.n - e.n_effective} 범위 밖)` : ''} | ${e.independent_min}–${e.independent_max} | ${e.methods.length} | ${esc(e.organisms.join(', ')) || '모름'} | ${pr.species_gap?.to_human ?? '—'} | ${e.verdict} |`);
  }
  for (const id of [...props.keys()].sort()) {
    const pr = props.get(id), e = propEvidence(pr, refs);
    L.push('', `## ${id}`, '', `**${esc(pr.subject?.name)}** (${pr.subject?.kind}) — ${pr.property}`, '');
    if (pr.subject?.term) L.push(`- 용어: \`${pr.subject.term}\``);
    if ((pr.bio || []).length) L.push(`- 분자 결합 (EXT-01 동결): ${pr.bio.map((b) => `\`${b}\``).join(', ')}`);
    L.push(`- 판정(계산): **${e.verdict}** · 출처 ${e.n_effective} · 독립 집단 ${e.independent_min}–${e.independent_max} · 방법 종류 ${e.methods.length} · ${e.refLevel}`);
    if (e.methods.length) L.push(`- 방법: ${e.methods.join(', ')}`);
    if (e.organisms.length) L.push(`- 종: ${e.organisms.join(', ')}`);
    if (pr.species_gap) L.push(`- 사람과의 간극: **${pr.species_gap.to_human}**${pr.species_gap.why ? ` — ${esc(pr.species_gap.why)}` : ''}${(pr.species_gap.refs || []).length ? ` (${pr.species_gap.refs.join(', ')})` : ''}`);
    if (e.conflicts.length) L.push(`- **수치 어긋남**: ${e.conflicts.map((c) => `${c[0]} vs ${c[1]} — ${c[2]}`).join(' / ')}`);
    if (e.incomparable.length) L.push(`- 비교 불가: ${e.incomparable.map((c) => `${c[0]} vs ${c[1]} — ${c[2]}`).join(' / ')}`);
    if (pr.notes) L.push('', `> ${esc(pr.notes)}`);
    L.push('', '| 문헌 | 태도 | 집단 | 방법 | 종 | 값 | 보여줌 | 보여주지 않음 |', '|---|---|---|---|---|---|---|---|');
    for (const x of pr.sources || []) {
      const r = refs.get(x.ref);
      const v = x.value ? `${x.value.point ?? `${x.value.low}–${x.value.high}`} ${x.value.unit}` : '—';
      L.push(`| ${x.ref} ${r ? `(${r.level})` : ''} | ${x.stance} | ${x.group ?? '모름'} | ${x.method_class ?? '모름'} | ${esc(x.organism ?? '모름')} | ${esc(v)} | ${esc(x.shows)} | ${esc(x.does_not_show)} |`);
    }
    const citing = [...claims.entries()].filter(([, c]) => (c.props || []).includes(id)).map(([i]) => i);
    if (citing.length) L.push('', `- 이 속성을 거는 명제: ${citing.join(', ')}`);
    if (pr.retired) L.push('', `- **철회**: ${esc(pr.retired_why)}`);
  }
  return L.join('\n');
}

function genPreregs(state) {
  const { pregs, runs, claims, props } = state;
  const L = ['# 예측 판정 (생성물)', '',
    '이 문서는 `ledger/log.jsonl` 에서 생성된다. 손으로 고치지 않는다.', '',
    '기준은 데이터를 보기 전에 사슬에 박힌다 — **순서가 증거다.** 실행기 출력에는 판결 칸이 없고',
    '(SCH-0113) 판정은 기준과 관측에서 다시 셈해 대조된다. 어긋나면 거부된다.', '',
    '`exploratory` 로 표시된 판정은 **검증이 아니다.** 예측자가 관찰을 미리 본 경우다.', ''];
  if (!pregs.size) { L.push('_아직 없다._'); return L.join('\n'); }
  L.push('| 번호 | 대상 | 종류 | 가려짐 | 기준 | 판정 |', '|---|---|---|---|---|---|');
  for (const id of [...pregs.keys()].sort()) {
    const pg = pregs.get(id);
    const last = pg.judgements[pg.judgements.length - 1];
    const cr = pg.criteria;
    const crs = cr ? `${cr.metric} ${cr.op} ${cr.op === 'between' ? `${cr.low}–${cr.high}` : cr.threshold}${cr.margin != null ? ` ±${cr.margin}` : ''} ${cr.unit}` : '없음 (산문)';
    L.push(`| [${id}](${anchor(id)}) | ${pg.target} | ${pg.kind} | ${pg.blind?.achieved ? '예' : '아니오'} | ${esc(crs)} | ${last ? `${last.verdict}${last.exploratory ? ' (탐색)' : ''}` : '**열림**'} |`);
  }
  for (const id of [...pregs.keys()].sort()) {
    const pg = pregs.get(id);
    L.push('', `## ${id}`, '', `**대상** ${pg.target} — ${esc((claims.get(pg.target) || props.get(pg.target))?.text ?? (props.get(pg.target)?.property ?? ''))}`, '',
      `- 물음: ${esc(pg.question)}`,
      `- 등록 seq: ${pg.seq} · 종류: ${pg.kind}`,
      `- 가려짐: **${pg.blind?.achieved ? '예' : '아니오'}**${pg.blind?.why ? ` — ${esc(pg.blind.why)}` : ''}`);
    if (pg.criteria) L.push(`- 기준: \`${pg.criteria.metric}\` ${pg.criteria.op} ${pg.criteria.op === 'between' ? `${pg.criteria.low}–${pg.criteria.high}` : pg.criteria.threshold}${pg.criteria.margin != null ? ` ±${pg.criteria.margin}` : ''} (${pg.criteria.unit})`);
    else L.push(`- 기준: 없음 — 가리는 법: ${esc(pg.decision_rule)}`);
    if (pg.engine) L.push(`- 실행기: \`${pg.engine}\``);
    if (pg.notes) L.push('', `> ${esc(pg.notes)}`);
    const mine = runs.filter((r) => r.prereg === id);
    for (const r of mine) {
      L.push('', `### 실행 seq ${r.seq}`, '', `- 실행기: \`${r.engine}\` · 입력 해시 \`${String(r.input_sha256).slice(0, 12)}…\``, '',
        '| 지표 | 값 |', '|---|---|');
      for (const [k, v] of Object.entries(r.output || {})) L.push(`| ${k} | ${esc(v)} |`);
    }
    for (const j of pg.judgements)
      L.push('', `### 판정 seq ${j.seq} — **${j.verdict}**${j.exploratory ? ' (탐색 — 검증 아님)' : ''}`, '', esc(j.why));
    if (!pg.judgements.length) L.push('', '**아직 판정되지 않았다.**');
  }
  return L.join('\n');
}

const GENERATED = [
  ['docs/CLAIMS.md', genClaims],
  ['docs/PREREGS.md', genPreregs],
  ['docs/PROPS.md', genProps],
  ['docs/TERMS.md', genTerms],
  ['docs/REFS.md', genRefs],
  ['docs/STATUS.md', genStatus],
];

// 손글 문서 — 자리 표시 숫자만 생성기가 채운다 (MOD-02)
const HANDWRITTEN = ['README.md', 'PLAN.md'];

// 자리 표시 숫자 (MOD-02) — <!--n:key-->33<!--/n-->
function markerValues(state) {
  const live = [...state.claims.values()].filter((c) => !c.retired);
  const curated = [...state.refs.values()].filter((r) => r.level === 'curated').length;
  return {
    claims: String(live.length),
    terms: String(state.terms.size),
    refs: String(state.refs.size),
    curated: String(curated),
    props: String([...state.props.values()].filter((p) => !p.retired).length),
    bound: String([...state.props.values()].filter((p) => !p.retired && (p.bio || []).length).length),
  };
}
function fillMarkers(text, vals) {
  return text.replace(/<!--n:([a-z_]+)-->(.*?)<!--\/n-->/g, (m, k, old) =>
    k in vals ? `<!--n:${k}-->${vals[k]}<!--/n-->` : m);
}

export function build(state, { write }) {
  const rep = new Report();
  fs.mkdirSync(P.docs, { recursive: true });
  for (const [rel, gen] of GENERATED) {
    const full = path.join(ROOT, rel);
    const next = gen(state) + '\n';
    const cur = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
    if (write) { if (cur !== next) fs.writeFileSync(full, next); }
    else if (cur !== next) rep.err(rel, 18, '생성물이 원본과 다르다 — build 를 돌려야 한다 (또는 손으로 고쳤다)');
  }
  for (const rel of HANDWRITTEN) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const cur = fs.readFileSync(full, 'utf8');
    const next = fillMarkers(cur, markerValues(state));
    if (write) { if (cur !== next) fs.writeFileSync(full, next); }
    else if (cur !== next) rep.err(rel, 18, '손글 문서의 자리 표시 숫자가 낡았다');
  }
  return rep;
}

// ── 쓰기 — 유일한 길 (MOD-05) ─────────────────────────────────────
function cmdApply(file) {
  const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ops = spec.ops || [];
  if (!ops.length) { console.error('ops 가 비었다'); process.exit(2); }
  const rep0 = new Report();
  const events = readLog(rep0);
  if (!rep0.ok) { printRep(rep0); console.error('\n기존 로그가 깨져 있다 — 덧붙이지 않는다.'); process.exit(1); }

  let prev = events.length ? events[events.length - 1].root : genesisPrev();
  let seq = events.length;
  const lines = [];
  for (const op of ops) {
    if (!EVENT_KINDS.has(op.kind)) { console.error(`알 수 없는 사건 종류: ${op.kind}`); process.exit(2); }
    seq += 1;
    const e = { seq, at: op.at || spec.at, kind: op.kind, payload: op.payload, prev };
    if (!e.at) { console.error('at (시각) 이 없다'); process.exit(2); }
    e.root = rootOf(e);
    lines.push(canon(e));
    prev = e.root;
  }
  fs.appendFileSync(P.log, lines.join('\n') + '\n');
  fs.writeFileSync(P.head, JSON.stringify({ ledger: LEDGER_NAME, count: seq, root: prev }, null, 2) + '\n');

  // 카운터 올리기 (줄지 않음)
  const meta = fs.existsSync(P.meta) ? JSON.parse(fs.readFileSync(P.meta, 'utf8')) : { next: {} };
  const bump = (k, id, re) => { const m = String(id).match(re); if (m) meta.next[k] = Math.max(meta.next[k] || 1, Number(m[1]) + 1); };
  for (const op of ops) {
    const id = op.payload?.id;
    bump('CLM', id, /^CLM-(\d+)$/); bump('TERMD', id, /^D(\d{2})$/);
    bump('TERMT', id, /^T(\d{2})$/); bump('REF', id, /^R(\d+)$/);
    bump('PROP', id, /^PROP-(\d+)$/);
  }
  fs.writeFileSync(P.meta, JSON.stringify(meta, null, 2) + '\n');
  console.log(`사건 ${ops.length}개 덧붙임 — seq ${seq}, root ${prev.slice(0, 12)}…`);
  return cmdCheck({ fix: true });
}

// ── 조회 (SCH-0047 깊이) ──────────────────────────────────────────
function cmdRead(id, depth) {
  const rep = new Report();
  const state = replay(readLog(rep), rep);
  const { claims, terms, refs, props } = state;
  const c = claims.get(id);
  if (!c) {
    const t = terms.get(id), r = refs.get(id), pr = props.get(id);
    if (pr) {
      const pe = propEvidence(pr, refs);
      console.log(`${id} · ${pr.subject?.name} (${pr.subject?.kind}) — ${pr.property}`);
      console.log(`  판정 ${pe.verdict} · 출처 ${pe.n_effective} · 독립 집단 ${pe.independent_min}–${pe.independent_max} · 방법 종류 ${pe.methods.length}`);
      if (pe.conflicts.length) console.log(`  수치 어긋남: ${pe.conflicts.map((x) => x.join(' / ')).join(' | ')}`);
      if (pe.incomparable.length) console.log(`  비교 불가: ${pe.incomparable.map((x) => x.join(' / ')).join(' | ')}`);
      console.log(`  종: ${pe.organisms.join(', ') || '모름'} · 사람과의 간극: ${pr.species_gap?.to_human ?? '—'}${pr.species_gap?.why ? ` (${pr.species_gap.why})` : ''}`);
      if ((pr.bio || []).length) console.log(`  분자 결합: ${pr.bio.join(', ')}`);
      if (pr.notes) console.log(`  메모: ${pr.notes}`);
      for (const x of pr.sources || []) {
        console.log(`\n    ${x.ref} [${refs.get(x.ref)?.level}] ${x.stance} · 집단 ${x.group ?? '모름'} · 방법 ${x.method_class ?? '모름'} · 종 ${x.organism ?? '모름'}`);
        if (x.value) console.log(`      값: ${x.value.point ?? `${x.value.low}–${x.value.high}`} ${x.value.unit}`);
        console.log(`      보여줌:        ${x.shows}`);
        console.log(`      보여주지 않음: ${x.does_not_show}`);
      }
      const using = [...claims.entries()].filter(([, y]) => (y.props || []).includes(id)).map(([i]) => i);
      if (using.length) console.log(`\n  이 속성을 거는 명제: ${using.join(', ')}`);
      return 0;
    }
    if (t) { console.log(`${id} · ${t.term} [${t.kind}]\n  ${t.definition}\n  아님: ${t.not}`); return 0; }
    if (r) { console.log(`${id} · ${r.level} · ${r.title}\n  확인내용: ${r.claim_checked ?? '(모름)'}\n  방법: ${r.method ?? '(모름)'}`); return 0; }
    console.error(`없는 번호: ${id}`); return 2;
  }
  const e = claimEvidence(c, refs);
  console.log(`${id} [${(c.tag || []).join(' ')}] ${e.verdict}${c.retired ? ' (철회)' : ''}`);
  console.log('  (문헌 수준이지 명제의 지지도가 아니다)');
  console.log(`  ${c.text}`);
  if (depth === 0) return 0;
  if ((c.terms || []).length) {
    console.log('\n  용어 (단어 단위 근거)');
    for (const tid of c.terms) { const t = terms.get(tid); console.log(`    ${tid} ${t?.term} — ${t?.definition}`); if (depth >= 2) console.log(`         아님: ${t?.not}`); }
  }
  if ((c.premises || []).length) {
    console.log('\n  전제 (문장 단위)');
    for (const p of c.premises) console.log(`    ${p} — ${claims.get(p)?.text}`);
  }
  if ((c.evidence || []).length) {
    console.log('\n  근거');
    for (const ev of c.evidence) {
      const r = refs.get(ev.ref);
      console.log(`    ${ev.ref} [${r?.level}] ${r?.title ?? ''}`);
      console.log(`      보여줌:        ${ev.shows}`);
      console.log(`      보여주지 않음: ${ev.does_not_show}`);
    }
  } else console.log('\n  근거: 없음');
  if ((c.props || []).length) {
    console.log('\n  속성 (한 주체의 한 특성에 걸린 다중출처)');
    for (const pid of c.props) {
      const pr = props.get(pid); if (!pr) continue;
      const pe = propEvidence(pr, refs);
      console.log(`    ${pid} ${pr.subject?.name} — ${pr.property}`);
      console.log(`      판정 ${pe.verdict} · 출처 ${pe.n_effective} · 독립 집단 ${pe.independent_min}–${pe.independent_max} · 방법 종류 ${pe.methods.length}`);
      if (depth >= 2) for (const x of pr.sources || [])
        console.log(`        ${x.ref} ${x.stance} · 집단 ${x.group ?? '모름'} — ${x.shows}`);
    }
  }
  console.log(`\n  반증 조건: ${c.falsifier || '— (없음)'}`);
  if (depth >= 2) {
    const sc = c.scope || {};
    console.log(`\n  범위: 종 ${sc.organism || '—'} · 시간척도 ${sc.timescale || '—'} · 측정 ${sc.measurement || '—'}`);
    for (const a of c.alternatives || []) console.log(`  대안 설명: ${a}`);
    if (c.notes) console.log(`  메모: ${c.notes}`);
    const back = [...claims.entries()].filter(([, x]) => (x.premises || []).includes(id)).map(([i]) => i);
    if (back.length) console.log(`  이 명제를 전제로 쓰는 곳: ${back.join(', ')}`);
  }
  return 0;
}

// ── 검사 명령 ─────────────────────────────────────────────────────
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

function cmdCheck({ fix = false } = {}) {
  const rep = new Report();
  const events = readLog(rep);
  const state = replay(events, rep);
  validate(state, rep);
  const brep = build(state, { write: fix });
  rep.errors.push(...brep.errors);
  printRep(rep);
  const live = [...state.claims.values()].filter((c) => !c.retired).length;
  const curated = [...state.refs.values()].filter((r) => r.level === 'curated').length;
  console.log(`\n사건 ${events.length} · 명제 ${live} · 용어 ${state.terms.size} · 문헌 ${state.refs.size} · 속성 ${state.props.size} (분자 결합 ${[...state.props.values()].filter((x) => (x.bio || []).length).length}) · 외부 스냅샷 ${state.exts.size}`);
  const scopes = {};
  for (const r of state.refs.values()) if (r.level === 'curated') scopes[r.read_scope ?? 'null'] = (scopes[r.read_scope ?? 'null'] || 0) + 1;
  const scopeStr = Object.entries(scopes).map(([k, v]) => `${k} ${v}`).join(' · ') || '없음';
  console.log(`식별자 해결(curated) 문헌: ${curated}/${state.refs.size} — 읽은 범위: ${scopeStr}`);
  console.log(`error ${rep.errors.length} · warn ${rep.warns.length}`);
  return rep.errors.length ? 1 : 0;
}

// ── CLI (직접 실행할 때만 — 거부 말뭉치가 import 할 수 있게) ──────
const invokedDirectly = process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (invokedDirectly) {
  const [, , cmd, ...rest] = process.argv;
  const argv = (flag, dflt) => { const i = rest.indexOf(flag); return i >= 0 ? rest[i + 1] : dflt; };
  switch (cmd) {
    case 'check': process.exit(cmdCheck()); break;
    case 'build': process.exit(rest.includes('--check') ? cmdCheck() : cmdCheck({ fix: true })); break;
    case 'apply': process.exit(cmdApply(rest[0])); break;
    case 'read': process.exit(cmdRead(rest[0], Number(argv('--depth', '1')))); break;
    case 'stat': process.exit(cmdCheck()); break;
    default:
      console.log('사용법: node tools/ledger.mjs <check|build|read|apply|stat>');
      process.exit(cmd ? 2 : 0);
  }
}

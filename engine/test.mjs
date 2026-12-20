#!/usr/bin/env node
// 거부 말뭉치 + 수용 + 기대 — 검사기가 막아야 할 것을 막고, 막지 말아야 할 것을 통과시키고, 계산이 맞는지 본다.
//
//   node engine/test.mjs
//
// M0(tools/test.mjs, 9d7edbd)의 방식을 따른다: 깨끗한 원장 사본에 변조를 가하고 check 를 돌려
// 기대한 규칙 번호로 거부되는지 본다. 바뀐 점: 규칙 번호는 ERROR 묶음 안에서만 찾는다(경고 줄은 세지 않는다).
// FLOOR.json 의 바닥값 아래로 내려가면 실패한다 — 시험 약화는 눈에 보이는 커밋이어야 한다.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { canon, rootOf } from './ledger.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TOOL = path.join(HERE, 'ledger.mjs');
const FIX = path.join(HERE, 'fixtures');

function freshCopy() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aitia-k0-'));
  fs.cpSync(path.join(ROOT, 'data/ledger'), path.join(tmp, 'data/ledger'), { recursive: true });
  return tmp;
}
const logPath = (w) => path.join(w, 'data/ledger/log.jsonl');
const readLines = (w) => fs.readFileSync(logPath(w), 'utf8').split('\n').filter((l) => l !== '');
const writeLines = (w, ls) => fs.writeFileSync(logPath(w), ls.join('\n') + '\n');

// 사슬을 올바르게 유지하며 덧붙인다 — 내용 규칙만 시험하기 위해. 카운터도 올린다(규칙 15 가 섞이지 않게).
function appendValid(w, events) {
  const ls = readLines(w);
  let prev = JSON.parse(ls[ls.length - 1]).root;
  let seq = ls.length;
  for (const ev of events) {
    seq += ev.seq_skip ? 2 : 1;
    const e = { seq, at: '2026-12-20T01:00:00Z', kind: ev.kind, payload: ev.payload, prev };
    e.root = rootOf(e);
    ls.push(canon(e));
    prev = e.root;
  }
  writeLines(w, ls);
  const hp = path.join(w, 'data/ledger/head.json');
  const head = JSON.parse(fs.readFileSync(hp, 'utf8'));
  head.count = ls.length; head.root = prev;
  fs.writeFileSync(hp, JSON.stringify(head, null, 2) + '\n');
  const mp = path.join(w, 'data/ledger/meta.json');
  const meta = JSON.parse(fs.readFileSync(mp, 'utf8'));
  for (const ev of events) {
    const m = String(ev.payload?.id ?? '').match(/^(CLM|OBS|EVD|EXT|PRE|PTH|ASM|DEF|ALT|DSC|OVR)-(\d+)$/);
    if (m) meta.next[m[1]] = Math.max(meta.next[m[1]] || 1, Number(m[2]) + 1);
  }
  fs.writeFileSync(mp, JSON.stringify(meta, null, 2) + '\n');
}

const MUTATIONS = {
  edit_external(w, a) {
    const f = path.join(w, a.path), t = fs.readFileSync(f, 'utf8');
    if (!t.includes(a.find)) throw new Error(`스냅샷에서 못 찾음: ${a.find}`);
    fs.writeFileSync(f, t.replace(a.find, a.replace));
  },
  remove_external(w, a) { fs.rmSync(path.join(w, a.path)); },
  tamper_line_keep_root(w, a) {
    const ls = readLines(w), e = JSON.parse(ls[a.index]);
    e.payload = { ...e.payload, text: '변조된 문장' };
    ls[a.index] = canon(e); writeLines(w, ls);
  },
  tamper_line_reroot(w, a) {
    const ls = readLines(w), e = JSON.parse(ls[a.index]);
    e.payload = { ...e.payload, text: '조용히 바꾼 문장' }; e.root = rootOf(e);
    ls[a.index] = canon(e); writeLines(w, ls);
  },
  tamper_last_line(w) {
    const ls = readLines(w), i = ls.length - 1, e = JSON.parse(ls[i]);
    e.payload = { ...e.payload, why: '마지막 줄만 몰래' }; e.root = rootOf(e);
    ls[i] = canon(e); writeLines(w, ls);
  },
  drop_line(w, a) { const ls = readLines(w); ls.splice(a.index, 1); writeLines(w, ls); },
  non_canonical(w, a) {
    const ls = readLines(w);
    ls[a.index] = JSON.stringify(JSON.parse(ls[a.index]), null, 1).replace(/\n\s*/g, ' ');
    writeLines(w, ls);
  },
  remove_head(w) { fs.rmSync(path.join(w, 'data/ledger/head.json')); },
  lower_counter(w, a) {
    const p = path.join(w, 'data/ledger/meta.json'), m = JSON.parse(fs.readFileSync(p, 'utf8'));
    m.next[a.key] = a.to; fs.writeFileSync(p, JSON.stringify(m, null, 2) + '\n');
  },
  edit_generated(w, a) { const p = path.join(w, a.file); fs.writeFileSync(p, fs.readFileSync(p, 'utf8') + '\n손으로 덧붙인 줄\n'); },
  append(w, a) { appendValid(w, a.events); },
  // 아래는 사슬 밖 파일을 건드리는 변조 (번호 사전·카운터·끝 해시·외부 파일)
  remove_file(w, a) { fs.rmSync(path.join(w, a.path)); },
  write_file(w, a) { const p = path.join(w, a.path); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, a.content); },
  edit_json(w, a) {
    const p = path.join(w, a.path), j = JSON.parse(fs.readFileSync(p, 'utf8'));
    for (const [k, v] of Object.entries(a.set || {})) { const ks = k.split('.'); let o = j; for (const x of ks.slice(0, -1)) o = o[x]; o[ks.at(-1)] = v; }
    for (const k of a.unset || []) { const ks = k.split('.'); let o = j; for (const x of ks.slice(0, -1)) o = o[x]; delete o[ks.at(-1)]; }
    fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n');
  },
  raw_log(w, a) {
    const p = logPath(w), t = fs.readFileSync(p, 'utf8');
    if (a.op === 'no_trailing_newline') fs.writeFileSync(p, t.replace(/\n$/, ''));
    else if (a.op === 'garbage_line') fs.writeFileSync(p, t + 'not json\n');
    else throw new Error(`알 수 없는 raw_log op: ${a.op}`);
  },
  multi(w, a) { for (const st of a.steps) MUTATIONS[st.kind](w, st); },
};

// 참조 대조용 환경 변수는 지운다 — 시험은 곁 저장소 없이도 같은 결과여야 한다.
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !['BIODB_ROOT', 'NMRSHIFTDB_ROOT'].includes(k)));
function run(w, args, extraEnv = {}) {
  const env = { ...ENV, AITIA_LEDGER_ROOT: w };
  for (const [k, v] of Object.entries(extraEnv)) env[k] = String(v).replace('${W}', w);
  try {
    const out = execFileSync('node', [TOOL, ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, out };
  } catch (e) { return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }; }
}
// ERROR 묶음 안의 규칙 줄만
function errorRules(out) {
  const lines = out.split('\n'), rules = [];
  let inErr = false;
  for (const l of lines) {
    if (/ERROR \d+/.test(l)) { inErr = true; continue; }
    if (/WARN \d+/.test(l) || l.trim() === '') { inErr = false; continue; }
    const m = l.match(/^\s*\[규칙\s*(\d+)\]/);
    if (inErr && m) rules.push(Number(m[1]));
  }
  return rules;
}
const withCopy = (fn) => { const w = freshCopy(); try { return fn(w); } finally { fs.rmSync(w, { recursive: true, force: true }); } };
const list = (d) => fs.readdirSync(path.join(FIX, d)).filter((f) => f.endsWith('.json')).sort().map((f) => [f, JSON.parse(fs.readFileSync(path.join(FIX, d, f), 'utf8'))]);
const get = (o, dotted) => dotted.split('.').reduce((a, k) => a?.[k], o);

const fails = [];
let pass = 0;
const rulesHit = new Set();
const collateral = [];

// 0) 깨끗한 원장은 통과해야 한다
withCopy((w) => { const r = run(w, ['check']); if (r.code !== 0) fails.push(`깨끗한 원장이 통과하지 못했다:\n${r.out}`); else pass += 1; });

// 1) 거부
const rej = list('rejections');
for (const [f, fx] of rej) withCopy((w) => {
  MUTATIONS[fx.mutate.kind](w, fx.mutate);
  const { code, out } = run(w, ['check'], fx.env || {});
  const rules = errorRules(out);
  if (code === 0) fails.push(`${f}: 통과해 버렸다 (거부돼야 함) — ${fx.name}`);
  else if (!rules.length) fails.push(`${f}: 거부는 됐으나 ERROR 규칙 줄이 없다 — ${fx.name}\n${out}`);
  else if (!rules.includes(fx.expect_rule)) fails.push(`${f}: 규칙 ${fx.expect_rule} 이 아닌 [${rules}] 로 거부 — ${fx.name}\n${out.split('\n').filter((l) => /규칙/.test(l)).slice(0, 3).join('\n')}`);
  else {
    pass += 1; rulesHit.add(fx.expect_rule);
    // 부수 규칙: 기대 규칙 말고 함께 걸린 것 (18 = 덧붙인 뒤 생성물이 낡음, 당연). 다른 것이 섞이면 고정물이 흐리다.
    const extra = [...new Set(rules)].filter((r) => r !== fx.expect_rule && r !== 18);
    if (extra.length) collateral.push(`${f}: 기대 ${fx.expect_rule} + 부수 [${extra}]`);
  }
});

// 2) 수용
const acc = list('accept');
for (const [f, fx] of acc) withCopy((w) => {
  MUTATIONS[fx.mutate.kind](w, fx.mutate);
  const { code, out } = run(w, ['check']);
  // 생성물 최신 여부(18)는 덧붙인 뒤라 당연히 어긋난다 — build 로 맞춘 뒤 본다
  if (code !== 0 && errorRules(out).every((r) => r === 18)) {
    const b = run(w, ['build']);
    if (b.code === 0) { pass += 1; return; }
    fails.push(`${f}: 수용돼야 하는데 거부 — ${fx.name}\n${b.out}`); return;
  }
  if (code !== 0) fails.push(`${f}: 수용돼야 하는데 거부 — ${fx.name}\n${out}`);
  else pass += 1;
});

// 3) 기대
const exp = list('expect');
for (const [f, fx] of exp) withCopy((w) => {
  MUTATIONS[fx.mutate.kind](w, fx.mutate);
  const q = fx.query;
  // 정당화 질의(WP3)는 원장이 규칙을 지킬 때만 의미가 있다 — build 뒤 check 가 통과해야 한다
  if (['status', 'ceiling', 'review', 'independent', 'asof', 'impact'].includes(q.cmd)) {
    const b = run(w, ['build']);
    if (b.code !== 0) { fails.push(`${f}: 기대 고정물의 원장이 규칙을 어긴다 — ${fx.name}\n${b.out}`); return; }
  }
  const r = q.cmd === 'foundation' ? run(w, ['foundation', ...q.ids, '--json'])
    : q.cmd === 'read' ? run(w, ['read', q.id])
    : run(w, [q.cmd, ...(q.ids || [q.id]), '--json']);
  let got;
  try { got = JSON.parse(r.out); } catch { fails.push(`${f}: 출력이 JSON 이 아니다\n${r.out}`); return; }
  const val = q.field ? get(got, q.field) : { roots: got.roots, independent: got.independent };
  if (canon(val) !== canon(fx.expect)) fails.push(`${f}: 기대 ${canon(fx.expect)} · 실제 ${canon(val)} — ${fx.name}`);
  else pass += 1;
});

// 4) 영향 미리보기는 원장을 바꾸지 않는다 (WP4 완료 조건). 규칙을 어기는 미리보기는 거부된다.
const ledgerFiles = (w) => ['log.jsonl', 'head.json', 'meta.json', 'STATUS.md'].map((f) => fs.readFileSync(path.join(w, 'data/ledger', f), 'utf8')).join('\u0000');
withCopy((w) => {
  const okOps = path.join(w, 'preview-ok.json'), badOps = path.join(w, 'preview-bad.json');
  fs.writeFileSync(okOps, JSON.stringify({ at: '2026-12-20T03:00:00Z', ops: [{ kind: 'obs.retract', payload: { id: 'OBS-0003', why: '미리보기' } }] }));
  fs.writeFileSync(badOps, JSON.stringify({ at: '2026-12-20T03:00:00Z', ops: [{ kind: 'obs.retract', payload: { id: 'OBS-0003' } }] }));
  const before = ledgerFiles(w);
  const a = run(w, ['impact', okOps]);
  const b = run(w, ['impact', badOps]);
  if (a.code !== 0 || !a.out.includes('변경 영향 보고서')) fails.push(`영향 미리보기가 보고서를 내지 못했다\n${a.out}`);
  else if (b.code === 0) fails.push('규칙을 어기는 미리보기가 통과했다');
  else if (ledgerFiles(w) !== before) fails.push('영향 미리보기가 원장을 바꿨다');
  else pass += 1;
});

// 5) 커밋된 판정·영향 보고서 샘플이 다시 만든 것과 같다 (결정론)
{
  let code = 0, out = '';
  try { out = execFileSync('node', [path.join(ROOT, 'engine/samples/make_samples.mjs'), '--check'], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { code = e.status ?? 1; out = String(e.stdout ?? '') + String(e.stderr ?? ''); }
  if (code !== 0) fails.push(`보고서 샘플 불일치\n${out}`); else pass += 1;
}

// ── 바닥값 ────────────────────────────────────────────────────────
const total = 3 + rej.length + acc.length + exp.length;
const floor = JSON.parse(fs.readFileSync(path.join(FIX, 'FLOOR.json'), 'utf8'));
const ported = rej.filter(([, fx]) => fx.ported_from).length;
if (rej.length < floor.rejections) fails.push(`거부 고정물 ${rej.length}개 < 바닥값 ${floor.rejections}`);
if (ported < floor.ported_from_m0) fails.push(`M0 이식 거부 ${ported}개 < 바닥값 ${floor.ported_from_m0}`);
if (rulesHit.size < floor.rules_biting) fails.push(`물리는 규칙 ${rulesHit.size}개 < 바닥값 ${floor.rules_biting}`);
if (acc.length < floor.accept) fails.push(`수용 고정물 ${acc.length}개 < 바닥값 ${floor.accept}`);
if (exp.length < floor.expect) fails.push(`기대 고정물 ${exp.length}개 < 바닥값 ${floor.expect}`);

if (collateral.length > floor.max_collateral) fails.push(`부수 규칙 섞인 고정물 ${collateral.length} > 허용 ${floor.max_collateral}`);
for (const x of fails) console.log('✗ ' + x);
if (collateral.length) { console.log(`부수 규칙이 섞인 거부 고정물 ${collateral.length}개:`); for (const x of collateral) console.log('  · ' + x); }

console.log(`\n${pass}/${total} 통과 · 거부 ${rej.length} (M0 이식 ${ported}) · 수용 ${acc.length} · 기대 ${exp.length} · 물리는 규칙 ${rulesHit.size}개 [${[...rulesHit].sort((a, b) => a - b).join(', ')}]`);
process.exit(fails.length ? 1 : 0);

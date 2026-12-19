#!/usr/bin/env node
// 거부 말뭉치 (SCH-0029) — 검사기가 막아야 할 변조를 실제로 막는지 시험한다.
//
//   node tools/test.mjs
//
// 각 fixture 는 깨끗한 원장 사본에 변조를 가한 뒤 check 를 돌려,
// 기대한 규칙 번호로 거부되는지 본다. 규칙이 느슨해지면 공격이 통과해 빨개진다.
// FLOOR.json 의 바닥값 아래로 내려가면 실패한다 — 시험 약화는 눈에 보이는 커밋이어야 한다.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { canon, rootOf } from './ledger.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'fixtures/rejections');
const TOOL = path.join(ROOT, 'tools/ledger.mjs');

function freshCopy() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'theorymain-reject-'));
  for (const d of ['ledger', 'docs', 'theory']) {
    if (fs.existsSync(path.join(ROOT, d))) fs.cpSync(path.join(ROOT, d), path.join(tmp, d), { recursive: true });
  }
  for (const f of ['README.md']) {
    if (fs.existsSync(path.join(ROOT, f))) fs.cpSync(path.join(ROOT, f), path.join(tmp, f));
  }
  return tmp;
}

const logPath = (w) => path.join(w, 'ledger/log.jsonl');
const readLines = (w) => fs.readFileSync(logPath(w), 'utf8').split('\n').filter((l) => l !== '');
const writeLines = (w, ls) => fs.writeFileSync(logPath(w), ls.join('\n') + '\n');

// 사슬을 올바르게 유지하며 사건을 덧붙인다 — 내용 규칙만 시험하기 위해.
function appendValid(w, events) {
  const ls = readLines(w);
  let prev = ls.length ? JSON.parse(ls[ls.length - 1]).root : null;
  if (prev === null) throw new Error('빈 로그');
  let seq = ls.length;
  for (const ev of events) {
    seq += 1;
    const e = { seq, at: '2026-12-19T07:00:00Z', kind: ev.kind, payload: ev.payload, prev };
    e.root = rootOf(e);
    ls.push(canon(e));
    prev = e.root;
  }
  writeLines(w, ls);
  const head = JSON.parse(fs.readFileSync(path.join(w, 'ledger/head.json'), 'utf8'));
  head.count = seq; head.root = prev;
  fs.writeFileSync(path.join(w, 'ledger/head.json'), JSON.stringify(head, null, 2) + '\n');
}

const MUTATIONS = {
  // 동결한 외부 스냅샷을 몰래 고친다 → 해시가 어긋나야 한다
  edit_external(w, a) {
    const f = path.join(w, a.path);
    const t = fs.readFileSync(f, 'utf8');
    if (!t.includes(a.find)) throw new Error(`스냅샷에서 못 찾음: ${a.find}`);
    fs.writeFileSync(f, t.replace(a.find, a.replace));
  },
  // 동결한 스냅샷 파일을 지운다
  remove_external(w, a) {
    fs.rmSync(path.join(w, a.path));
  },
  // 사슬 — 중간 줄의 내용만 바꾼다 (root 는 그대로) → root 재계산 불일치
  tamper_line_keep_root(w, a) {
    const ls = readLines(w);
    const e = JSON.parse(ls[a.index]);
    e.payload = { ...e.payload, text: '변조된 문장' };
    ls[a.index] = canon(e);
    writeLines(w, ls);
  },
  // 사슬 — 내용과 root 를 함께 바꾼다 → 다음 줄의 prev 가 어긋난다
  tamper_line_reroot(w, a) {
    const ls = readLines(w);
    const e = JSON.parse(ls[a.index]);
    e.payload = { ...e.payload, text: '조용히 바꾼 문장' };
    e.root = rootOf(e);
    ls[a.index] = canon(e);
    writeLines(w, ls);
  },
  // 마지막 줄 변조 + 사슬 복구 → 따로 고정한 끝 해시로만 잡힌다
  tamper_last_line(w) {
    const ls = readLines(w);
    const i = ls.length - 1;
    const e = JSON.parse(ls[i]);
    e.payload = { ...e.payload, text: '마지막 줄만 몰래' };
    e.root = rootOf(e);
    ls[i] = canon(e);
    writeLines(w, ls);
  },
  drop_line(w, a) { const ls = readLines(w); ls.splice(a.index, 1); writeLines(w, ls); },
  non_canonical(w, a) {
    const ls = readLines(w);
    ls[a.index] = JSON.stringify(JSON.parse(ls[a.index]), null, 1).replace(/\n\s*/g, ' ');
    writeLines(w, ls);
  },
  remove_head(w) { fs.rmSync(path.join(w, 'ledger/head.json')); },
  lower_counter(w, a) {
    const p = path.join(w, 'ledger/meta.json');
    const m = JSON.parse(fs.readFileSync(p, 'utf8'));
    m.next[a.key] = a.to;
    fs.writeFileSync(p, JSON.stringify(m, null, 2) + '\n');
  },
  edit_generated(w, a) {
    const p = path.join(w, a.file);
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8') + '\n손으로 덧붙인 줄\n');
  },
  append(w, a) { appendValid(w, a.events); },
};

function run(w) {
  try {
    const out = execFileSync('node', [TOOL, 'check'], {
      env: { ...process.env, THEORYMAIN_ROOT: w }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') };
  }
}

// ── 실행 ──────────────────────────────────────────────────────────
const files = fs.readdirSync(FIX).filter((f) => f.endsWith('.json')).sort();
let pass = 0;
const fails = [];
const rulesHit = new Set();

for (const f of files) {
  const fx = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
  const w = freshCopy();
  try {
    const mut = MUTATIONS[fx.mutate.kind];
    if (!mut) { fails.push(`${f}: 알 수 없는 변조 ${fx.mutate.kind}`); continue; }
    mut(w, fx.mutate);
    const { code, out } = run(w);
    const errLines = out.split('\n').filter((l) => /^\s*\[규칙/.test(l));
    const hit = errLines.some((l) => l.includes(`[규칙${String(fx.expect_rule).padStart(2)}]`));
    const errorsPresent = /ERROR \d+/.test(out);
    if (code === 0) fails.push(`${f}: 통과해 버렸다 (거부돼야 함) — ${fx.name}`);
    else if (!errorsPresent) fails.push(`${f}: 거부는 됐으나 ERROR 가 없다 — ${fx.name}`);
    else if (!hit) fails.push(`${f}: 규칙 ${fx.expect_rule} 이 아닌 다른 이유로 거부 — ${fx.name}\n      ${errLines.slice(0, 3).join('\n      ')}`);
    else { pass += 1; rulesHit.add(fx.expect_rule); }
  } finally {
    fs.rmSync(w, { recursive: true, force: true });
  }
}

const floor = JSON.parse(fs.readFileSync(path.join(ROOT, 'FLOOR.json'), 'utf8'));
const floorFails = [];
if (files.length < floor.rejections) floorFails.push(`거부 사례 ${files.length} < 바닥값 ${floor.rejections}`);
if (rulesHit.size < floor.rules_enforced) floorFails.push(`무는 것이 확인된 규칙 ${rulesHit.size} < 바닥값 ${floor.rules_enforced}`);

console.log(`거부 말뭉치 ${pass}/${files.length} 통과 · 무는 것이 확인된 규칙 ${[...rulesHit].sort((a, b) => a - b).join(', ')}`);
for (const m of fails) console.log(`  \x1b[31m실패\x1b[0m ${m}`);
for (const m of floorFails) console.log(`  \x1b[31m바닥값\x1b[0m ${m}`);
process.exit(fails.length || floorFails.length ? 1 : 0);

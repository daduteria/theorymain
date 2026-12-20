#!/usr/bin/env node
// NMR 계약의 독립 검증 — Node 재구현(contract.mjs)이 원래 Python(rules4.py)과 같은 판단을 하는가, 새 규칙이 실제 기록을 막지 않는가.
//
//   node engine/verify/nmr_parity.mjs [실제기록.jsonl]
//
// 1) 고정물: 기존 거부 5·수용 4 + 새 거부 6·수용 1. 기존 것은 두 구현의 규칙 코드가 같아야 하고,
//    새 거부는 Node 가 기대 코드로 막고 Python 은 통과시켜야 한다(= 결함이 실제로 있었다는 기록).
// 2) 변조 대조: 실제 기록(없으면 고정물)에 결정론적 변조를 가해 두 구현의 R-A..R-E 코드가 같은지 본다.
// 3) 실제 기록 전체: Python 이 기록 당시 낸 오류(py_errors)와 Node 레거시 코드가 같고, 새 규칙 R-F..R-J 거부가 0 이어야 한다.

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadRegistry, validateLegacy, validateNew, codes } from '../adapters/nmr/contract.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const PY = process.env.PYTHON || 'python3';
const reg = loadRegistry();
const fails = [];
const log = (s) => console.log(s);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function pyBatch(recs) {
  const out = execFileSync(PY, ['-B', path.join(HERE, 'rules4_batch.py')], { input: recs.map((r) => JSON.stringify(r)).join('\n') + '\n', encoding: 'utf8', maxBuffer: 1 << 30 });
  return out.trim().split('\n').map((l) => JSON.parse(l));
}
const readDir = (d) => fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort().map((f) => [f, JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))]);
const strip = (r) => { const x = { ...r }; delete x._expect; delete x._why; return x; };

// ── 1) 고정물 ──────────────────────────────────────────────────────
const P4 = path.join(ROOT, 'experiments/nmr_pilot4/fixtures');
const NEW = path.join(ROOT, 'engine/adapters/nmr/fixtures');
const groups = [
  ['기존 거부', readDir(path.join(P4, 'reject')), 'legacy-reject'],
  ['기존 수용', readDir(path.join(P4, 'accept')), 'accept'],
  ['새 거부', readDir(path.join(NEW, 'reject')), 'new-reject'],
  ['새 수용', readDir(path.join(NEW, 'accept')), 'accept'],
];
let fx = 0;
for (const [label, items, mode] of groups) {
  const py = pyBatch(items.map(([, r]) => strip(r)));
  items.forEach(([f, r], i) => {
    const rec = strip(r), legacy = codes(validateLegacy(reg, rec)), nw = codes(validateNew(reg, rec)), pyc = codes(py[i]);
    let ok = same(legacy, pyc);
    if (mode === 'legacy-reject') ok = ok && legacy.includes(r._expect);   // 새 규칙이 함께 걸릴 수 있다(부수 거부로 출력에 남긴다)
    if (mode === 'accept') ok = ok && !legacy.length && !nw.length;
    if (mode === 'new-reject') ok = ok && !pyc.length && nw.includes(r._expect);
    log(`${ok ? '✓' : '✗'} ${label} ${f}: Python [${pyc}] · Node 레거시 [${legacy}] · Node 새 규칙 [${nw}]`);
    if (!ok) fails.push(`${label} ${f}`);
    fx += 1;
  });
}

// ── 2) 변조 대조 ──────────────────────────────────────────────────
const MUT = [
  ['결과=가름', (r) => { r.result = '가름'; }],
  ['결과=방법상 불가', (r) => { r.result = '가를 수 없음(방법상 불가)'; }],
  ['조건 상태 지움', (r) => { r.condition = { ...(r.condition || {}) }; delete r.condition.status; }],
  ['배정 사용=참', (r) => { r.observation = { ...r.observation, assignment_used: true }; }],
  ['nucleus 지움', (r) => { r.method = { ...r.method }; delete r.method.nucleus; }],
  ['dimensionality 지움', (r) => { r.method = { ...r.method }; delete r.method.dimensionality; }],
  ['기준 비움', (r) => { r.criteria = []; }],
  ['기준 PEAKCOUNT v1(폐기)', (r) => { r.criteria = [...(r.criteria || []), { id: 'PEAKCOUNT', version: 1 }]; }],
  ['기준 미등록', (r) => { r.criteria = [{ id: 'NOPE', version: 9 }]; }],
  ['purpose=comparison', (r) => { r.purpose = 'comparison'; }],
  ['alt=거울상', (r) => { r.alt_kind = '거울상'; r.candidate_role = 'alternative'; }],
  ['method_id 미등록', (r) => { r.method_id = 'X'; }],
];
async function sampleReal(file, every) {
  const out = [];
  if (!file || !fs.existsSync(file)) return out;
  const rl = readline.createInterface({ input: fs.createReadStream(file) });
  let i = 0;
  for await (const line of rl) { if (i++ % every === 0) out.push(JSON.parse(line).record); }
  return out;
}
const realFile = process.argv[2];
const base = (await sampleReal(realFile, 97));
const seeds = base.length ? base : groups.flatMap(([, items]) => items.map(([, r]) => strip(r)));
const mutated = [];
for (const r of seeds) for (const [, m] of MUT) { const x = JSON.parse(JSON.stringify(r)); m(x); mutated.push(x); }
// 두 변조 겹치기 (짝마다 하나)
for (const r of seeds) for (let a = 0; a < MUT.length; a++) { const b = (a * 5 + 3) % MUT.length; if (a === b) continue; const x = JSON.parse(JSON.stringify(r)); MUT[a][1](x); MUT[b][1](x); mutated.push(x); }
const pyM = pyBatch(mutated);
let mDiff = 0;
const codeHist = {};
mutated.forEach((r, i) => {
  const a = codes(validateLegacy(reg, r)), b = codes(pyM[i]);
  for (const c of b) codeHist[c] = (codeHist[c] || 0) + 1;
  if (!same(a, b)) { mDiff += 1; if (mDiff <= 5) fails.push(`변조 불일치: Python [${b}] Node [${a}] ${JSON.stringify(r).slice(0, 200)}`); }
});
log(`\n변조 대조: 바탕 ${seeds.length}건${base.length ? ' (실제 기록 97건마다 1건)' : ' (고정물)'} × 변조 → ${mutated.length}건, 두 구현 불일치 ${mDiff}건 · Python 이 낸 코드 분포 ${JSON.stringify(codeHist)}`);

// ── 3) 실제 기록 전체 ─────────────────────────────────────────────
if (realFile && fs.existsSync(realFile)) {
  const rl = readline.createInterface({ input: fs.createReadStream(realFile) });
  let n = 0, legacyDiff = 0, newRej = 0, pyRej = 0;
  const byRole = {}, newCodes = {};
  for await (const line of rl) {
    const { record, py_errors } = JSON.parse(line);
    n += 1;
    const k = `${record.candidate_role}/${record.result}`; byRole[k] = (byRole[k] || 0) + 1;
    if (py_errors.length) pyRej += 1;
    if (!same(codes(validateLegacy(reg, record)), codes(py_errors))) legacyDiff += 1;
    const nw = validateNew(reg, record);
    if (nw.length) { newRej += 1; for (const c of codes(nw)) newCodes[c] = (newCodes[c] || 0) + 1; if (newRej <= 3) fails.push(`실제 기록이 새 규칙에 걸림: ${nw.join(' / ')}`); }
  }
  log(`실제 기록 ${n}건: Python 거부 ${pyRej} · 레거시 코드 불일치 ${legacyDiff} · 새 규칙(R-F..R-J) 거부 ${newRej} ${JSON.stringify(newCodes)}`);
  log(`결과 분포 ${JSON.stringify(byRole)}`);
  if (legacyDiff) fails.push(`실제 기록 레거시 불일치 ${legacyDiff}`);
} else log('실제 기록 파일 없음 — 3) 건너뜀 (U)');

log(`\n고정물 ${fx}건 · 실패 ${fails.length}`);
for (const f of fails) log('✗ ' + f);
process.exit(fails.length ? 1 : 0);

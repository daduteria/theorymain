#!/usr/bin/env node
// 시험의 시험 — 검사기의 규칙을 하나씩 일부러 끄고(오류 → 경고로 강등) engine/test.mjs 가 빨개지는지 본다.
// 어떤 규칙을 꺼도 시험이 통과하면, 그 규칙은 시험이 지키지 않는 규칙이다.
//
//   node engine/verify/mutate_checker.mjs

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const RULES = [1, 2, 3, 7, 13, 14, 15, 16, 18, 20, 31, 34, 35, 36, 37, 40, 41, 42, 43, 44, 45, 46, 48];
const SITES = process.argv.includes('--sites');
const rows = [];
if (SITES) {
  // 호출 자리 하나씩: 오류를 내는 자리(rep.err / E(…))를 한 곳만 끄고 시험을 돌린다.
  const targets = [];
  for (const f of ['engine/ledger.mjs', 'engine/contracts/obs.mjs']) {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const re = f.endsWith('ledger.mjs') ? /rep\??\.err\(/g : /\bE\(\d+, /g;
    let m; while ((m = re.exec(s))) targets.push({ f, at: m.index, line: s.slice(0, m.index).split('\n').length, text: s.slice(m.index, s.indexOf('\n', m.index)).trim().slice(0, 90) });
  }
  const res = [];
  for (const t of targets) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'k0-site-'));
    try {
      fs.cpSync(path.join(ROOT, 'engine'), path.join(tmp, 'engine'), { recursive: true });
      fs.cpSync(path.join(ROOT, 'data'), path.join(tmp, 'data'), { recursive: true });
      const p = path.join(tmp, t.f), s = fs.readFileSync(p, 'utf8');
      const rest = s.slice(t.at);
      const repl = t.f.endsWith('ledger.mjs') ? rest.replace(/^rep\??\.err\(/, 'rep?.warn(') : rest.replace(/^E\(/, '((..._) => {})(');
      fs.writeFileSync(p, s.slice(0, t.at) + repl);
      let code = 0;
      try { execFileSync('node', [path.join(tmp, 'engine/test.mjs')], { stdio: 'pipe', encoding: 'utf8' }); } catch (e) { code = e.status ?? 1; }
      res.push({ ...t, caught: code !== 0 });
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  const miss = res.filter((x) => !x.caught);
  for (const x of miss) console.log(`✗ ${x.f}:${x.line} 을 꺼도 시험이 통과 — ${x.text}`);
  console.log(`\n호출 자리 ${res.length}곳 중 ${res.length - miss.length}곳이 시험에 지켜진다 (${(100 * (res.length - miss.length) / res.length).toFixed(1)}%)`);
  process.exit(0);
}
for (const r of RULES) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'k0-mut-'));
  try {
    fs.cpSync(path.join(ROOT, 'engine'), path.join(tmp, 'engine'), { recursive: true });
    fs.cpSync(path.join(ROOT, 'data'), path.join(tmp, 'data'), { recursive: true });
    let changed = 0;
    for (const f of ['engine/ledger.mjs', 'engine/contracts/obs.mjs']) {
      const p = path.join(tmp, f);
      let s = fs.readFileSync(p, 'utf8');
      const before = s;
      // ledger: rep.err(where, N, …) → rep.warn(where, N, …) / build 의 rep.err(rel, 18, …) 포함
      s = s.replace(new RegExp(`rep\\?*\\.err\\(([^,]+), ${r}, `, 'g'), (m, w) => `rep?.warn(${w}, ${r}, `);
      // contracts: E(N, …) → (()=>{})(N, …)
      s = s.replace(new RegExp(`\\bE\\(${r}, `, 'g'), `((..._) => {})(${r}, `);
      // validateObservation 결과를 원장이 그대로 err 로 옮기므로, 규칙 번호로 걸러 강등
      if (f === 'engine/ledger.mjs') s = s.replace('for (const e of validateObservation(o)) rep.err(at, e.rule, e.msg);', `for (const e of validateObservation(o)) (e.rule === ${r} ? rep.warn : rep.err).call(rep, at, e.rule, e.msg);`);
      if (s !== before) { fs.writeFileSync(p, s); changed += 1; }
    }
    let code = 0;
    try { execFileSync('node', [path.join(tmp, 'engine/test.mjs')], { stdio: 'pipe', encoding: 'utf8' }); } catch (e) { code = e.status ?? 1; }
    rows.push({ rule: r, caught: code !== 0, changed });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
for (const x of rows) console.log(`${x.caught ? '✓' : '✗'} 규칙 ${String(x.rule).padStart(2)} 을 끄면 시험이 ${x.caught ? '빨개진다' : '통과해 버린다'}`);
const missed = rows.filter((x) => !x.caught);
console.log(`\n${rows.length - missed.length}/${rows.length} 규칙이 시험에 지켜진다`);
process.exit(missed.length ? 1 : 0);

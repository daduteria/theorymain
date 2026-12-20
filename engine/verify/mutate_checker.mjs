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
const RULES = [1, 2, 3, 7, 13, 14, 15, 16, 18, 20, 31, 34, 35, 36, 37, 40, 41, 42, 43, 44, 45, 46, 48, 50, 51, 52, 53, 54, 55, 56, 57];
const FILES = ['engine/ledger.mjs', 'engine/contracts/obs.mjs', 'engine/justify.mjs', 'engine/report.mjs'];
const SITES = process.argv.includes('--sites');
// 의미 규칙 (WP3·WP4 계산): engine/justify.mjs·report.mjs 의 계산 규칙을 하나씩 뒤집고 기대 고정물이 빨개지는지 본다.
//   node engine/verify/mutate_checker.mjs --semantics
const SEMANTICS = [
  ['판정 없는 전제 = 보류', "let av = a ? ASSESS_VALUES.premise[a.value] : '보류';", "let av = a ? ASSESS_VALUES.premise[a.value] : '예';"],
  ['판정 없는 링크 = 보류', "let lv = la ? ASSESS_VALUES.link[la.value] : '보류';", "let lv = la ? ASSESS_VALUES.link[la.value] : '예';"],
  ['링크 판정값 반영 (I08)', "let lv = la ? ASSESS_VALUES.link[la.value]", "let lv = la ? '예'"],
  ['판정 없는 충분성·공동 조건 = 보류', "if (!x) return { value: '보류'", "if (!x) return { value: '예'"],
  ['최소 고정점 (I10 순환)', "let val = new Map([...claims.keys()].map((k) => [k, '아니오']));", "let val = new Map([...claims.keys()].map((k) => [k, '예']));"],
  ['맥락 이전 차단 (I07)', "if (diff.length && !str(a?.transfer_why))", "if (false && diff.length)"],
  ['철회한 관측은 전제 탈락 (I05)', "if (o?.retired) { rv = '아니오';", "if (o?.retired) { rv = '예';"],
  ['흉내 대안은 보류 (I17)', "return { value: '보류', why: `대안이 흉내", "return { value: '예', why: `대안이 흉내"],
  ['가름 판별이 대안을 푼다 (I17)', "if (disc?.result === '가름')", "if (false)"],
  ['공통 오류 넘김에 상쇄 조건 필요 (I19)', "if (cv !== '아니오') return { value: '보류'", "if (cv !== '아니오') return { value: '예'"],
  ['상쇄 조건 성립이면 넘김 (I19)', "if (cv === '예') return { value: '예'", "if (false) return { value: '예'"],
  ['undercut 은 링크를 막는다 (I15)', "...ucs.map((u) => (u.value === '아니오' ? '예' : '보류'))", "...ucs.map(() => '예')"],
  ['rebut 은 심사된 반대 경로만 (I15)', "const live = rb.filter((r) => r.value === '예');", "const live = rb.filter((r) => r.value !== '아니오');"],
  ['rebut 은 반영된다 (I15)', "if (c.retired) s = '철회';\n    else if (base === '예') s = live.length ? '상충' : '범위 있는 지지';", "if (c.retired) s = '철회';\n    else if (base === '예') s = '범위 있는 지지';"],
  ['넘김 표지 전파 (I20)', "if (overridden.has(pr.ref)) flags.push", "if (false) flags.push"],
  ['넘김은 보류를 지지로 (I20)', "if (v === '보류' && ovrBy.has(cid))", "if (false)"],
  ['조건부 조건 기록 (I04)', "if (a.value === '조건부') flags.push", "if (false) flags.push"],
  ['토대 공유는 독립 아님 (I06)', "if (originShared && !sharedObs.length)", "if (false)"],
  ['같은 관측 원천은 독립 아님 (I12)', "if (sharedObs.length) why.push", "if (false) why.push"],
  ['검토 순서: 흉내 전제 앞으로', "const pr = x.if_wrong === '흉내' ? 1", "const pr = x.if_wrong === '흉내' ? 3"],
  ['상한은 지지된 층까지', "const ok = chain.filter((c) => ev.status.get(c).value === '범위 있는 지지');", "const ok = chain;"],
  ['경로 사이 OR', "let v = c.retired ? '아니오' : OR(ps.map((p) => nextPath.get(p.id)));", "let v = c.retired ? '아니오' : AND(ps.map((p) => nextPath.get(p.id)));"],
  ['전제 명제 상태 물려받음 (I03)', "rv = cur.get(pr.ref);", "rv = '예';"],
  ['원천 철회는 파생 전제를 막는다 (I06)', "if (o.retired) return d;", "if (false) return d;"],
  // WP4 (engine/report.mjs)
  ['영향: 막힌 경로', "if (a && a.value === '예' && b.value !== '예') blocked.push", "if (false) blocked.push", 'engine/report.mjs'],
  ['영향: 살아남은 독립 경로', "if (alive.length) surviving.push", "if (false) surviving.push", 'engine/report.mjs'],
  ['영향: 토대 공유 경로 쌍', "if (r.value !== '예') shared.push", "if (false) shared.push", 'engine/report.mjs'],
  ['영향: 경로만 막힌 명제는 하위로 번지지 않음', "const moved = new Set([...changed.map((x) => x.claim), ...ceilings.map((x) => x.claim)]);", "const moved = new Set([...changed.map((x) => x.claim), ...ceilings.map((x) => x.claim), ...touched]);", 'engine/report.mjs'],
  ['영향: 하위 주장', "for (const c of [...moved]) for (const u of users.get(c) || []) if (moved.has(u)) downstream.add(u);", "", 'engine/report.mjs'],
  ['영향: 상한 변화', "if (a.ceiling !== b.ceiling) ceilings.push", "if (false) ceilings.push", 'engine/report.mjs'],
  ['영향: 넘김 표시', "if (b.overridden && String(a.overridden) !== String(b.overridden)) overrides.push", "if (false) overrides.push", 'engine/report.mjs'],
  ['영향: 보류로 바뀐 이유', "if (b.status === '보류' && a.status !== '보류') {", "if (false) {", 'engine/report.mjs'],
  ['과거 시점 last-N (I13)', "return Math.max(0, n - Number(m[1]));", "return n;", 'engine/report.mjs'],
];
if (process.argv.includes('--semantics')) {
  const res = [];
  for (const [name, from, to, file = 'engine/justify.mjs'] of SEMANTICS) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'k0-sem-'));
    try {
      fs.cpSync(path.join(ROOT, 'engine'), path.join(tmp, 'engine'), { recursive: true });
      fs.cpSync(path.join(ROOT, 'data'), path.join(tmp, 'data'), { recursive: true }); fs.cpSync(path.join(ROOT, 'docs/generated/samples'), path.join(tmp, 'docs/generated/samples'), { recursive: true });
      const p = path.join(tmp, file), s = fs.readFileSync(p, 'utf8');
      if (s.split(from).length !== 2) { res.push({ name, caught: null }); continue; }
      fs.writeFileSync(p, s.replace(from, to));
      let code = 0, out = '';
      try { execFileSync('node', [path.join(tmp, 'engine/test.mjs')], { stdio: 'pipe', encoding: 'utf8' }); } catch (e) { code = e.status ?? 1; out = e.stdout; }
      const failed = (out.match(/^✗ ([^:]+):/gm) || []).map((x) => x.slice(2, -1)).slice(0, 4);
      res.push({ name, caught: code !== 0, failed });
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  for (const x of res) console.log(`${x.caught === null ? '?' : x.caught ? '✓' : '✗'} ${x.name}${x.caught === null ? ' — 뒤집을 자리를 못 찾음' : x.caught ? ` — 빨개진 고정물: ${x.failed.join(', ')}` : ' — 뒤집어도 시험이 통과'}`);
  const bad = res.filter((x) => !x.caught);
  console.log(`\n의미 규칙 ${res.length}개 중 ${res.length - bad.length}개가 시험에 지켜진다`);
  process.exit(bad.length ? 1 : 0);
}

const rows = [];
if (SITES) {
  // 호출 자리 하나씩: 오류를 내는 자리(rep.err / E(…))를 한 곳만 끄고 시험을 돌린다.
  const targets = [];
  for (const f of FILES) {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const re = f.endsWith('obs.mjs') ? /\bE\(\d+, /g : /rep\??\.err\(/g;
    let m; while ((m = re.exec(s))) targets.push({ f, at: m.index, line: s.slice(0, m.index).split('\n').length, text: s.slice(m.index, s.indexOf('\n', m.index)).trim().slice(0, 90) });
  }
  const res = [];
  for (const t of targets) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'k0-site-'));
    try {
      fs.cpSync(path.join(ROOT, 'engine'), path.join(tmp, 'engine'), { recursive: true });
      fs.cpSync(path.join(ROOT, 'data'), path.join(tmp, 'data'), { recursive: true }); fs.cpSync(path.join(ROOT, 'docs/generated/samples'), path.join(tmp, 'docs/generated/samples'), { recursive: true });
      const p = path.join(tmp, t.f), s = fs.readFileSync(p, 'utf8');
      const rest = s.slice(t.at);
      const repl = t.f.endsWith('obs.mjs') ? rest.replace(/^E\(/, '((..._) => {})(') : rest.replace(/^rep\??\.err\(/, 'rep?.warn(');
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
    fs.cpSync(path.join(ROOT, 'data'), path.join(tmp, 'data'), { recursive: true }); fs.cpSync(path.join(ROOT, 'docs/generated/samples'), path.join(tmp, 'docs/generated/samples'), { recursive: true });
    let changed = 0;
    for (const f of FILES) {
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

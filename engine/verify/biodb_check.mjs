#!/usr/bin/env node
// make-bio-database 참조 어댑터의 의미 보존 검증 (어댑터와 독립된 경로로 대조한다).
//
//   BIODB_ROOT=<고정 커밋 사본> node engine/verify/biodb_check.mjs
//
// 1) 어댑터 값 = 저쪽 CLI(dbtool.mjs simulate --rate) 출력 값 = 부록 재현 값 (결정론)
// 2) 같은 입력 두 번 → 같은 바이트 (결정론), 같은 seed 두 번 → 같은 분포, 다른 seed → 다른 분포 (확률론)
// 3) 입력 기원에 따라 관측 종류가 정해진다 — 실측 입력이 섞여도 하나라도 가정이면 hypothetical
// 4) 비교 함수 출력에 판결 칸이 없고, 원래 꼬리표는 external_label 로 보존된다
// 5) 고정 커밋이 아니면 부르지 않는다
// 6) 복사하지 않았다 — engine/ 안에 저쪽 소스와 연속 3줄 이상 같은 덩어리가 없다 (한 줄 관용구는 목록으로 보고)
// 7) 어댑터 출력이 모두 관측 계약을 통과한다

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as B from '../adapters/biodb/biodb.mjs';
import { canon } from '../ledger.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const fails = [];
let n = 0;
const ok = (cond, label, detail = '') => { n += 1; console.log(`${cond ? '✓' : '✗'} ${label}${detail ? ' — ' + detail : ''}`); if (!cond) fails.push(label); };
const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

const h = B.open();
const GTP = 'examples/scenarios/gtp-regeneration-hypothetical.json';
const BD = 'examples/scenarios/stochastic-birth-death-hypothetical.json';
const TCA = 'examples/scenarios/tca-measured-kinetics-hypothetical.json';

// ── 1) 결정론: 어댑터 = 직접 호출 = CLI = 부록 ──────────────────────
const det = B.deterministic(h, { scenarioRel: GTP, target: 'D000051', extId: 'EXT-0002', idBase: 'OBS-90' });
const direct = h.C.simulateRate(h.db, 'D000051', { scenario: h.SCN.load(path.join(h.root, GTP)).scenario, t_end: 60, dt: 1e-3 });
ok(det.raw.final['D000039|cytosol'] === direct.final['D000039|cytosol'], '어댑터 cAMP = 직접 호출 cAMP', `${det.raw.final['D000039|cytosol']}`);
const cli = execFileSync('node', ['dbtool.mjs', 'simulate', 'D000051', '--rate', '--scenario', GTP], { cwd: h.root, encoding: 'utf8', maxBuffer: 1 << 28 });
const cliCamp = Number((cli.match(/([\d.]+)× cAMP@세포질/) || [])[1]);
ok(cliCamp.toFixed(2) === det.raw.final['D000039|cytosol'].toFixed(2), '어댑터 cAMP = 저쪽 CLI 출력 (소수 둘째 자리)', `CLI ${cliCamp}`);
ok(det.raw.final['D000039|cytosol'].toFixed(2) === '2297.20', '부록 재현값과 같다 (gtp-regeneration cAMP 2297.20)');
const base = h.C.simulateRate(h.db, 'D000051', { scenario: null, t_end: 60, dt: 1e-3 });
ok(base.zeroAt['D000032|cytosol'] === 0.05 && base.zeroAt['D000035|cytosol'] === 0.1, '기본 실행 ATP 0.05 s · GTP 0.1 s 고갈 (부록)', canon(base.zeroAt));
ok(base.stalls?.S000005?.t === 0.051, '기본 실행 S000005 정지 0.051 s (부록)', `${base.stalls?.S000005?.t}`);
const det2 = B.deterministic(h, { scenarioRel: GTP, target: 'D000051', extId: 'EXT-0002', idBase: 'OBS-90' });
ok(canon(det.raw) === canon(det2.raw), '결정론 실행 두 번 → 같은 바이트', det.raw.irHash ? `irHash ${String(det.raw.irHash).slice(0, 12)}…` : '');

// ── 2) 확률론: seed ───────────────────────────────────────────────
const s1 = B.stochastic(h, { scenarioRel: BD, target: 'D000174', species: 'D000165|nucleoplasm', n: 5, seed: null, extId: 'EXT-0003', id: 'OBS-9001' });
const s1b = B.stochastic(h, { scenarioRel: BD, target: 'D000174', species: 'D000165|nucleoplasm', n: 5, seed: null, extId: 'EXT-0003', id: 'OBS-9001' });
const s2 = B.stochastic(h, { scenarioRel: BD, target: 'D000174', species: 'D000165|nucleoplasm', n: 5, seed: 7, extId: 'EXT-0003', id: 'OBS-9002' });
ok(s1.execution.seed === 20261009, 'seed 미지정이면 시나리오 seed(20261009)를 그대로 기록', `${s1.execution.seed}`);
ok(canon(s1.xs) === canon(s1b.xs), '같은 seed 두 번 → 같은 분포', canon(s1.xs));
ok(canon(s1.xs) !== canon(s2.xs), '다른 seed → 다른 분포', `seed 7: ${canon(s2.xs)}`);
const direct2 = h.ORCH.runEnsemble(h.db, 'D000174', h.SCN.read(path.join(h.root, BD)), 5, { commitment: false }).map((r) => r.final.N['D000165|nucleoplasm']);
ok(canon(direct2) === canon(s1.xs), '어댑터 분포 = 직접 runEnsemble', canon(direct2));
ok(s1.obs.uncertainty?.kind === 'distribution' && typeof s1.obs.uncertainty.sd === 'number', '확률론 관측에 퍼짐(sd)이 붙는다', `sd ${s1.obs.uncertainty.sd?.toFixed(3)}`);

// ── 3) 입력 기원 → 관측 종류 ────────────────────────────────────────
ok(det.sc.status === 'mixed' && det.make(1, 'q', 0, 'u').kind === 'hypothetical', 'gtp-regeneration (assumed+unrecorded) → hypothetical', canon(det.sc.origin));
const tca = B.deterministic(h, { scenarioRel: TCA, target: 'D000148', extId: 'EXT-0002', idBase: 'OBS-91' });
ok(tca.sc.origin.measured > 0 && tca.make(1, 'q', 0, 'u').kind === 'hypothetical', "'measured-kinetics' 시나리오도 실측 입력이 일부뿐이면 hypothetical (이름·저쪽 표시를 믿지 않음)", canon(tca.sc.origin));
ok(base.hypothetical === false, `저쪽 hypothetical 표시는 기본 실행을 false 로 적는다 — 기본값도 실측이 아니므로 어댑터는 이 표시를 쓰지 않는다 (gtp-regeneration=${direct.hypothetical}, 기본 실행=${base.hypothetical})`);
ok(B.inputsStatus({ measured: 3 }) === 'measured' && B.inputsStatus({ measured: 3, assumed: 1 }) === 'mixed' && B.inputsStatus({}) === 'unrecorded', '입력 기원 분류 규칙');

// ── 4) 비교 함수: 판결 칸 분리 ──────────────────────────────────────
const o = { use: 'validation', observable: 'cAMP', value: 100, uncertainty: { kind: 'sd', sd: 10 }, replicates: 3, unit: 'nM' };
const cr = B.compareRaw(h, o, [95, 98, 102, 99], [150, 155, 149, 152]);
const raw = h.OC.verdict(o, [95, 98, 102, 99], [150, 155, 149, 152]);
ok(!('verdict' in cr) && !JSON.stringify(cr.stats).includes('"verdict":'), '어댑터 비교 출력에 verdict 칸이 없다');
ok(cr.external_label === raw.verdict && cr.external_preferred === raw.preferred, '원래 꼬리표는 external_label 로 보존', `${cr.external_label} / ${cr.external_preferred}`);
ok(canon(cr.stats.discrimination) === canon(JSON.parse(JSON.stringify(raw.discrimination))), '통계 원자료는 그대로', `delta ${raw.discrimination?.delta}`);

// ── 5) 고정 커밋이 아니면 부르지 않는다 ────────────────────────────
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'biodb-pin-'));
try {
  execFileSync('git', ['clone', '-q', '--shared', '--no-checkout', h.root, tmp]);
  execFileSync('git', ['-C', tmp, 'checkout', '-q', `${B.PIN.commit}~1`]);
  let threw = null;
  try { B.open(tmp); } catch (e) { threw = e.message; }
  ok(threw && /고정 커밋이 아니다/.test(threw), '다른 커밋 사본은 거부', threw?.slice(0, 60));
  execFileSync('git', ['-C', tmp, 'checkout', '-q', B.PIN.commit]);
  fs.appendFileSync(path.join(tmp, 'core.js'), '\n// 고친 줄\n');
  threw = null;
  try { B.open(tmp); } catch (e) { threw = e.message; }
  ok(threw && /작업 트리/.test(threw), '고정 커밋이어도 추적 파일을 고친 사본은 거부', threw?.slice(0, 60));
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

// ── 6) 복사하지 않았다 ────────────────────────────────────────────
const walk = (d, ext) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (['node_modules', '.git', 'pkg', 'target'].includes(e.name) ? [] : walk(path.join(d, e.name), ext)) : (ext.some((x) => e.name.endsWith(x)) ? [path.join(d, e.name)] : []));
const theirs = new Set();
for (const f of walk(h.root, ['.js', '.mjs', '.rs'])) for (const l of fs.readFileSync(f, 'utf8').split('\n')) { const t = l.trim(); if (t.length >= 40) theirs.add(t); }
// 모듈 가져오기 줄(import … from 'node:…')은 누구나 같은 모양이라 뺀다
const BOILER = /^(import .* from '(node:)?[a-z_/]+';|const \w+ = require\('(node:)?[a-z_/]+'\);)$/;
// 판단 기준: 연속 3줄 이상이 같으면 복사로 본다. 한 줄짜리 일치는 흔한 관용구일 수 있어 목록으로만 보고한다.
const single = [], blocks = [];
for (const f of walk(path.join(ROOT, 'engine'), ['.mjs', '.js', '.py', '.json'])) {
  const ls = fs.readFileSync(f, 'utf8').split('\n').map((l) => l.trim());
  let run = [];
  const flush = () => { if (run.length >= 3) blocks.push(`${path.relative(ROOT, f)}: ${run.length}줄 — ${run[0].slice(0, 50)}`); run = []; };
  for (const t of ls) {
    if (t.length >= 40 && !BOILER.test(t) && theirs.has(t)) { run.push(t); single.push(`${path.relative(ROOT, f)}: ${t}`); }
    else if (t !== '') flush();
  }
  flush();
}
ok(blocks.length === 0, `engine/ 안에 저쪽 소스(40자 이상 줄 ${theirs.size}개)와 연속 3줄 이상 같은 덩어리 없음`, `한 줄 일치 ${single.length}개(관용구): ${single.join(' | ')}`);

// ── 7) 계약 ───────────────────────────────────────────────────────
const outs = [det.make(2, 'q', 1, 'u'), det.make(3, 'q', 1, 'u'), s1.obs, s2.obs, tca.make(1, 'q', 1, 'u')];
const bad = outs.flatMap((x) => B.contractCheck(x).map((e) => `${x.id}: [${e.rule}] ${e.msg}`));
ok(bad.length === 0, `어댑터 출력 ${outs.length}개 모두 관측 계약 통과`, bad.slice(0, 2).join(' | '));

console.log(`\n${n - fails.length}/${n} 통과`);
process.exit(fails.length ? 1 : 0);

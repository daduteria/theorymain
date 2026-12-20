// make-bio-database 참조 어댑터 (D3 ④안).
//
// 원칙
//  - 코드를 복사하지 않는다. 사용 권한(라이선스) 확인 전까지는 곁에 둔 저장소를 고정 커밋에서 require 해 부르기만 한다.
//  - 고정 커밋(PIN)과 작업 트리가 깨끗한지 먼저 확인한다. 다르면 부르지 않는다.
//  - 결과는 관측 계약(engine/contracts/obs.mjs)에 맞는 객체로만 내보낸다. 판결(verdict)·승격을 하지 않는다.
//  - 저쪽 '가상' 표시를 믿지 않고, 입력 기원(sceneOrigin)을 세어 관측 종류를 정한다:
//      입력이 모두 실측 → simulated, 하나라도 아니면 → hypothetical (원장 규칙 45).
//  - 저쪽 비교 함수(obs_compare.verdict)의 꼬리표는 'external_label' 로 이름을 바꿔 원자료와 분리한다
//    (원장 규칙 35: 실행기 출력에 판결 칸 금지). 판정은 우리 사전등록·판정자가 다시 센다.
//
// 저장소 위치: 환경 변수 BIODB_ROOT. 없으면 어댑터는 실행되지 않는다(U).

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { validateObservation } from '../../contracts/obs.mjs';

export const PIN = {
  repo: 'https://github.com/Duckiteat/make-bio-database',
  commit: 'fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d',
  license: null,            // 저장소에 LICENSE 파일 없음 (2026-12-20 확인). 복사 금지, 참조 호출만.
};

const fileSha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs) => { if (xs.length < 2) return null; const m = mean(xs); return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)); };

// 고정 커밋 확인 후 저쪽 모듈을 부를 수 있는 손잡이를 돌려준다.
export function open(root = process.env.BIODB_ROOT) {
  if (!root) throw new Error('BIODB_ROOT 가 없다 — make-bio-database 저장소 위치를 알려 줘야 한다');
  root = path.resolve(root);
  const head = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  if (head !== PIN.commit) throw new Error(`고정 커밋이 아니다: HEAD ${head} ≠ PIN ${PIN.commit}`);
  const dirty = execFileSync('git', ['-C', root, 'status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8' }).trim();
  if (dirty) throw new Error('저장소 작업 트리가 고정 커밋과 다르다(수정된 추적 파일 있음) — 부르지 않는다');
  const req = createRequire(path.join(root, 'index.js'));
  const C = req('./core.js');
  const dbPath = path.join(root, 'data/db.json');
  return {
    root, commit: head, req, C,
    SCN: req('./scenarios.js'),
    SO: req('./judicial/scene_origin.js'),
    ORCH: req('./orchestrator.js'),
    OC: req('./judicial/obs_compare.js'),
    db: C.normalize(JSON.parse(fs.readFileSync(dbPath, 'utf8'))),
    dbSha: fileSha(dbPath),
  };
}

// 입력 기원 세기 → 우리 어휘 (measured|abstracted|assumed|unrecorded|mixed)
export function inputsStatus(count) {
  const ks = Object.keys(count || {}).filter((k) => count[k] > 0);
  if (ks.length === 1 && ['measured', 'abstracted', 'assumed', 'unrecorded'].includes(ks[0])) return ks[0];
  return ks.length ? 'mixed' : 'unrecorded';
}

function scenarioOf(h, scenarioRel, target) {
  const full = path.join(h.root, scenarioRel);
  const L = h.SCN.load(full);
  const so = h.SO.sceneOrigin(h.db, L.scenario, { target, used: L.used });
  return { L, sha: fileSha(full), origin: so.count, status: inputsStatus(so.count) };
}

// 공통 관측 골격 — 출처·조건·단위·버전·불확실성·적용 범위 키를 모두 채운다(모르면 null).
function obsSkeleton({ id, h, sc, scenarioRel, target, quantity, value, unit, uncertainty, conditions, execution, extId }) {
  const kind = execution.inputs_status === 'measured' ? 'simulated' : 'hypothetical';
  return {
    id, kind, quantity, value, unit, uncertainty, conditions,
    origin: { group: 'make-bio-database', dataset: `${path.basename(scenarioRel)}@${h.commit.slice(0, 7)}`, instrument: null, lot: null, sample: null, method_class: 'kinetic-simulation' },
    version: `make-bio-database@${h.commit}`,
    scope: {
      applies_to: `시뮬레이션 모형 안의 값 — 대상 ${target}, 시나리오 ${path.basename(scenarioRel)}`,
      not_for: ['실측값 대체', '경험적 주장의 근거'],
      input_origin_count: sc.origin,
    },
    source: { ext: extId, locator: scenarioRel },
    execution,
  };
}

// 결정론 실행: simulateRate 한 번. 관측 = 선택한 지표들.
export function deterministic(h, { scenarioRel, target, t_end = 60, dt = 1e-3, extId, idBase }) {
  const sc = scenarioOf(h, scenarioRel, target);
  const r = h.C.simulateRate(h.db, target, { scenario: sc.L.scenario, t_end, dt });
  if (r.error) throw new Error(`simulateRate: ${r.error}`);
  const execution = {
    mode: 'deterministic', engine: 'make-bio-database core.simulateRate', engine_commit: h.commit,
    input_sha256: sc.sha, db_sha256: h.dbSha, inputs_status: sc.status, seed: null, replicates: 1,
    params: { target, t_end, dt },
  };
  // 저쪽이 내는 원자료만 옮긴다 (판결 없음)
  const raw = { zeroAt: r.zeroAt, stalls: Object.fromEntries(Object.entries(r.stalls || {}).map(([k, v]) => [k, v.t])), final: r.final, irHash: r.irHash };
  return { sc, raw, execution, make: (n, quantity, value, unit) => obsSkeleton({
    id: `${idBase}${n}`, h, sc, scenarioRel, target, quantity, value, unit,
    uncertainty: null,   // 결정론 모형 값: 반복 퍼짐이 없다. 모형 오차는 모른다(null).
    conditions: { t_end_s: t_end, dt_s: dt, reservoirs: 'finite(기본)' }, execution, extId }) };
}

// 확률론 실행: runEnsemble n 회, seed 고정. 관측 = 끝 시점 분포 요약.
export function stochastic(h, { scenarioRel, target, species, n, seed, extId, id }) {
  const sc = scenarioOf(h, scenarioRel, target);
  const base = h.SCN.read(path.join(h.root, scenarioRel));
  const scn = seed == null ? base : { ...base, stochastic: { ...(base.stochastic || {}), seed } };
  const usedSeed = scn.stochastic?.seed;
  const raws = h.ORCH.runEnsemble(h.db, target, scn, n, { commitment: false });
  if (raws.error) throw new Error(`runEnsemble: ${raws.error}`);
  const xs = raws.map((r) => r.final.N[species]);
  const execution = {
    mode: 'stochastic', engine: `make-bio-database orchestrator.runEnsemble (${raws[0].engine})`, engine_commit: h.commit,
    input_sha256: sc.sha, db_sha256: h.dbSha, inputs_status: sc.status, seed: usedSeed, replicates: n,
    params: { target, species, t_end: raws[0].t_end, trajectories: `0..${n - 1}` },
  };
  const obs = obsSkeleton({
    id, h, sc, scenarioRel, target, quantity: `${species} 끝 시점 분자 수 분포`,
    value: { mean: mean(xs), min: Math.min(...xs), max: Math.max(...xs), n: xs.length, values: xs },
    unit: '분자 수',
    uncertainty: { kind: 'distribution', sd: sd(xs), basis: `궤적 ${n}개의 표본 표준편차 (seed ${usedSeed})` },
    conditions: { t_end: raws[0].t_end, commitment: false }, execution, extId,
  });
  return { sc, xs, execution, obs };
}

// 관찰 대조: 저쪽 obs_compare.verdict 의 원자료. 꼬리표는 external_label 로 옮기고 판결 칸은 남기지 않는다.
export function compareRaw(h, o, predA, predB, opt) {
  const r = h.OC.verdict(o, predA, predB, opt);
  if (r.error) return { error: r.error };
  const { verdict, preferred, ...rest } = r;
  return { external_label: verdict, external_preferred: preferred, stats: JSON.parse(JSON.stringify(rest)) };
}

// 어댑터 출력 계약 검사 — 원장에 넣기 전에 관측 계약을 통과해야 한다.
export function contractCheck(obs) {
  const errs = validateObservation(obs);
  for (const k of ['verdict', 'pass', 'supported', 'refuted', 'conclusion'])
    if (JSON.stringify(obs).includes(`"${k}":`)) errs.push({ rule: 35, msg: `어댑터 출력에 판결 칸 '${k}' 가 있다` });
  return errs;
}

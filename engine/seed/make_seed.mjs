#!/usr/bin/env node
// 씨앗 원장 사건 만들기 — 실측 1, 결정론 계산(가상) 2, 확률론 계산(가상) 1, 명제 2, 사전등록·실행·판정 1벌.
//
//   BIODB_ROOT=<make-bio-database 고정 커밋 사본> NMRSHIFTDB_ROOT=<nmrshiftdb2withsignals.sd 가 있는 폴더> \
//     node engine/seed/make_seed.mjs            → engine/seed/ops_seed.json, data/ledger/ext/EXT-0001.json
//   node engine/ledger.mjs apply engine/seed/ops_seed.json
//
// 시각은 고정한다(같은 입력이면 같은 바이트). 외부 코드는 복사하지 않고 어댑터로 부르기만 한다.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as B from '../adapters/biodb/biodb.mjs';
import { canon } from '../ledger.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AT = '2026-12-20T00:00:00Z';
const fileSha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const die = (m) => { console.error(m); process.exit(1); };

// ── EXT-0001: 우리 NMR 등록부 스냅샷 (자기 저장소, 고정 커밋 f3698a1) ─────────
const NMR_COMMIT = 'f3698a1e8e53ca204b11d2854293380177a20812';
const files = {};
for (const f of ['method_capability.json', 'criteria.json']) {
  const rel = `experiments/nmr_pilot4/${f}`;
  const atCommit = execFileSync('git', ['-C', ROOT, 'show', `${NMR_COMMIT}:${rel}`], { encoding: 'utf8' });
  files[rel] = JSON.parse(atCommit);
}
const snapRel = 'data/ledger/ext/EXT-0001.json';
fs.writeFileSync(path.join(ROOT, snapRel), JSON.stringify({
  source: { repo: 'daduteria/theorymain', commit: NMR_COMMIT, paths: Object.keys(files) }, files }, null, 1) + '\n');

// ── 실측: nmrshiftdb2 레코드 하나 ────────────────────────────────
const NMR_ROOT = process.env.NMRSHIFTDB_ROOT || die('NMRSHIFTDB_ROOT 가 없다');
const SD = 'nmrshiftdb2withsignals.sd';
const sdFull = path.join(NMR_ROOT, SD);
const sdSha = fileSha(sdFull);
const REC = '20026468';
const rec = fs.readFileSync(sdFull, 'utf8').replace(/\r\n/g, '\n').split('$$$$\n').find((r) => r.includes(`> <nmrshiftdb2 ID>\n${REC}\n`)) || die(`레코드 ${REC} 없음`);
const field = (name) => { const m = rec.match(new RegExp(`> <${name.replace(/[[\]]/g, '\\$&')}>\\n([^\\n]*)`)); return m ? m[1].trim() : null; };
const unrep = (v) => (v == null || /^0:Unreported/.test(v) ? null : v);
const peaks = field('Spectrum 13C 0').split('|').filter(Boolean).map((p) => { const [shift, mult, atom] = p.split(';'); return { shift_ppm: Number(shift), multiplicity: mult.replace(/^[\d.]+/, ''), atom: Number(atom) }; });

// ── 계산: make-bio-database 참조 호출 ────────────────────────────
const h = B.open();
const GTP = 'examples/scenarios/gtp-regeneration-hypothetical.json';
const BD = 'examples/scenarios/stochastic-birth-death-hypothetical.json';
const det = B.deterministic(h, { scenarioRel: GTP, target: 'D000051', extId: 'EXT-0002', idBase: 'OBS-000' });
const campFinal = det.raw.final['D000039|cytosol'];
const gtpEnd = h.C.simulateRate(h.db, 'D000051', { scenario: det.sc.L.scenario, t_end: 60, dt: 1e-3 }).reservoirs['D000035|cytosol'].end;
const obs2 = det.make(2, 'cAMP@세포질 60 s 시점 분자 수 (D000039|cytosol)', campFinal, '분자 수');
const obs3 = det.make(3, 'GTP@세포질 저장소 60 s 시점 양 (D000035|cytosol)', gtpEnd, '분자 수');
const sto = B.stochastic(h, { scenarioRel: BD, target: 'D000174', species: 'D000165|nucleoplasm', n: 5, seed: null, extId: 'EXT-0003', id: 'OBS-0004' });
for (const o of [obs2, obs3, sto.obs]) { const e = B.contractCheck(o); if (e.length) die(`어댑터 출력 계약 위반 ${o.id}: ${JSON.stringify(e)}`); }

const obs1 = {
  id: 'OBS-0001', kind: 'measured',
  quantity: '13C 화학적 이동 목록 (원자별)',
  value: peaks, unit: 'ppm',
  uncertainty: { kind: 'none_reported', basis: '레코드에 불확실성 없음. 값은 소수 첫째 자리까지 기록됨' },
  conditions: { solvent: unrep(field('Solvent')), temperature_K: unrep(field('Temperature [K]')), field_MHz: unrep(field('Field Strength [MHz]')), assignment_method: unrep(field('Assignment Method')) },
  origin: { group: null, dataset: 'nmrshiftdb2withsignals', instrument: null, lot: null, sample: `nmrshiftdb2:${REC}`, method_class: '1D-13C' },
  version: `nmrshiftdb2withsignals.sd sha256:${sdSha}`,
  scope: { applies_to: `nmrshiftdb2 레코드 ${REC} (InChIKey ${field('INChI key')}) 의 이 스펙트럼`, not_for: ['용매·온도 의존 해석 (조건 미보고)'] },
  source: { ext: 'EXT-0004', locator: `nmrshiftdb2 ID ${REC} / Spectrum 13C 0` },
};
const ctx = (o) => ({ 대상: null, 종: null, 시료_매트릭스: null, 기기: null, 방법: null, 시간: null, 조건: null, 관심량: null, 용도: null, ...o });
const shifts = [...new Set(peaks.map((p) => p.shift_ppm))].sort((a, b) => a - b);

const ops = [
  { kind: 'ext.add', payload: { id: 'EXT-0001', mode: 'snapshot', repo: 'daduteria/theorymain', commit: NMR_COMMIT, path: snapRel, sha256: fileSha(path.join(ROOT, snapRel)), why: 'NMR 4차 방법 능력 표와 기준 등록부를 판정 시점 판으로 동결' } },
  { kind: 'ext.add', payload: { id: 'EXT-0002', mode: 'reference', repo: B.PIN.repo, commit: B.PIN.commit, path: GTP, sha256: fileSha(path.join(h.root, GTP)), root_env: 'BIODB_ROOT', why: '라이선스 확인 전 — 복사하지 않고 고정 커밋 파일 해시만 기록 (D3 ④)' } },
  { kind: 'ext.add', payload: { id: 'EXT-0003', mode: 'reference', repo: B.PIN.repo, commit: B.PIN.commit, path: BD, sha256: fileSha(path.join(h.root, BD)), root_env: 'BIODB_ROOT', why: '라이선스 확인 전 — 복사하지 않고 고정 커밋 파일 해시만 기록 (D3 ④)' } },
  { kind: 'ext.add', payload: { id: 'EXT-0004', mode: 'reference', repo: 'nmrshiftdb2', commit: null, retrieved: '2026-12-19', url: 'https://sourceforge.net/projects/nmrshiftdb2/files/data/nmrshiftdb2withsignals.sd/download', path: SD, sha256: sdSha, root_env: 'NMRSHIFTDB_ROOT', why: 'NMR 1–4차가 쓴 같은 파일 (NMR_PILOTS_REPORT 의 sha256 과 같음). 받은 날짜는 이 사본의 파일 시각' } },
  { kind: 'obs.add', payload: obs1 },
  { kind: 'claim.add', payload: { id: 'CLM-0001', type: 'empirical', layer: '판독값', text: `nmrshiftdb2 레코드 ${REC} 의 13C 스펙트럼에는 서로 다른 이동값 ${shifts.length}개(${shifts.join(', ')} ppm)가 기록돼 있다.`,
    context: ctx({ 대상: `nmrshiftdb2:${REC}`, 시료_매트릭스: null, 방법: '1D-13C', 관심량: '13C 화학적 이동', 용도: '판독값 확인' }) } },
  { kind: 'evid.add', payload: { id: 'EVD-0001', obs: 'OBS-0001', claim: 'CLM-0001', stance: 'supports', why: '레코드의 피크 목록을 그대로 읽음 (판독값 층 — 구조 동정은 주장하지 않는다)' } },
  { kind: 'obs.add', payload: obs2 },
  { kind: 'obs.add', payload: obs3 },
  { kind: 'obs.add', payload: sto.obs },
  { kind: 'claim.add', payload: { id: 'CLM-0002', type: 'hypothesis', text: 'GTP 재생 공급이 있는 가상 시나리오에서, 이 모형은 60 s 동안 cAMP 를 시작값(1000)보다 많이 쌓는다.' } },
  { kind: 'evid.add', payload: { id: 'EVD-0002', obs: 'OBS-0002', claim: 'CLM-0002', stance: 'supports', why: '모형 안 결정론 실행 값. 입력 기원 assumed 7 · unrecorded 14 — 가상이므로 가설의 근거로만 건다' } },
  { kind: 'prereg.add', payload: { id: 'PRE-0001', kind: 'computational', target: 'CLM-0002', question: 'GTP 재생 시나리오 60 s 끝에서 cAMP 분자 수가 1000 이상인가', engine: 'make-bio-database core.simulateRate @fb53c5f',
    criteria: { metric: 'cAMP_final', op: '>=', threshold: 1000, unit: '분자 수' },
    blind: { achieved: false, why: '단계 A 감사(2026-12-19)에서 같은 실행의 cAMP 2297.20 을 이미 보았다 — 탐색으로만 판정한다' } } },
];
// 실행·판정은 사전등록 뒤 seq 에 온다. run 의 seq = 사전등록 seq + 1, judge 는 그 다음.
const runSeq = ops.length + 1;
ops.push({ kind: 'run.add', payload: { prereg: 'PRE-0001', engine: 'make-bio-database core.simulateRate @fb53c5f', input_sha256: fileSha(path.join(h.root, GTP)), output: { cAMP_final: campFinal } } });
ops.push({ kind: 'prereg.judge', payload: { id: 'PRE-0001', run: runSeq, verdict: 'agree', exploratory: true, why: `cAMP_final ${campFinal.toFixed(2)} ≥ 1000. 가려지지 않은 사전등록이라 검증이 아니라 탐색이다` } });

const out = { at: AT, ops: ops.map((o) => ({ ...o, at: AT })) };
fs.writeFileSync(path.join(ROOT, 'engine/seed/ops_seed.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`ops ${ops.length}개 → engine/seed/ops_seed.json`);
console.log(canon({ cAMP_final: campFinal, gtp_end: gtpEnd, stochastic_finals: sto.xs, seed: sto.execution.seed, inputs: { gtp: det.sc.origin, bd: sto.sc.origin } }));

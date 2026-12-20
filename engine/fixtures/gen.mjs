#!/usr/bin/env node
// 거부·수용·기대 고정물 만들기. 결과 JSON 은 커밋한다(이 스크립트는 만드는 방법의 기록).
//   node engine/fixtures/gen.mjs
// 씨앗 원장(data/ledger/log.jsonl)의 번호·해시를 기준으로 만든다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const log = fs.readFileSync(path.join(ROOT, 'data/ledger/log.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const ext = Object.fromEntries(log.filter((e) => e.kind === 'ext.add').map((e) => [e.payload.id, e.payload]));
const runSeq = log.find((e) => e.kind === 'run.add').seq;
const claimLine = log.findIndex((e) => e.payload.id === 'CLM-0001');

const clone = (x) => JSON.parse(JSON.stringify(x));
const ctx = { 대상: null, 종: null, 시료_매트릭스: null, 기기: null, 방법: null, 시간: null, 조건: null, 관심량: null, 용도: null };
const claim = (o = {}) => ({ id: 'CLM-9001', type: 'empirical', layer: '관찰', text: '시험용 명제.', context: clone(ctx), ...o });
const measured = (o = {}) => ({
  id: 'OBS-9001', kind: 'measured', quantity: '시험량', value: 1, unit: 'nM',
  uncertainty: { kind: 'sd', sd: 0.1 }, conditions: {},
  origin: { group: 'lab-A', dataset: 'ds-1', instrument: null, lot: null, sample: 's-1', method_class: 'assay' },
  version: 'v1', scope: { applies_to: '시험' }, source: { ext: 'EXT-0004', locator: 'x' }, ...o,
});
const exec = (o = {}) => ({ mode: 'deterministic', engine: 'e', engine_commit: 'c', input_sha256: ext['EXT-0002'].sha256, inputs_status: 'measured', seed: null, replicates: 1, ...o });
const simulated = (o = {}) => ({ ...measured({ kind: 'simulated', source: { ext: 'EXT-0002', locator: 'x' }, origin: { group: 'model', dataset: null, instrument: null, lot: null, sample: null, method_class: 'simulation' } }), execution: exec(), ...o });
const hypothetical = (o = {}) => simulated({ kind: 'hypothetical', execution: exec({ inputs_status: 'assumed' }), ...o });
const without = (o, k) => { const x = clone(o); delete x[k]; return x; };
const ev = (kind, payload) => ({ kind, payload });
const app = (...events) => ({ kind: 'append', events });

const R = [];   // [파일, 이름, 기대 규칙, 변조]
const P = (file, name, rule, mutate, origin, env) => R.push({ file, name, rule, mutate, origin, env });

// ── M0 에서 이식한 도메인 중립 거부 21개 (origin = M0 고정물 번호) ──────────
P('01-dup-claim-id', '이미 있는 명제 번호를 다시 쓴다', 1, app(ev('claim.add', claim({ id: 'CLM-0001' }))), 'M0-01');
P('04-premise-cycle', '전제가 서로를 가리켜 순환한다', 3, app(ev('claim.add', claim({ premises: ['CLM-9002'] })), ev('claim.add', claim({ id: 'CLM-9002', premises: ['CLM-9001'] }))), 'M0-04');
P('07-stored-status', '검증 상태를 저장한다 — 스스로 올릴 수 있게 된다', 7, app(ev('claim.add', claim({ status: 'verified' }))), 'M0-07');
P('10-chain-tamper-keep-root', '중간 줄 내용만 바꾼다 (root 그대로)', 13, { kind: 'tamper_line_keep_root', index: claimLine }, 'M0-10');
P('11-chain-tamper-reroot', '중간 줄 내용과 root 를 함께 바꾼다', 13, { kind: 'tamper_line_reroot', index: claimLine }, 'M0-11');
P('12-chain-drop-line', '중간 줄을 지운다', 13, { kind: 'drop_line', index: claimLine }, 'M0-12');
P('13-non-canonical-line', '줄을 정준 직렬화가 아닌 모양으로 바꾼다', 13, { kind: 'non_canonical', index: claimLine }, 'M0-13');
P('14-last-line-tamper', '마지막 줄만 바꾸고 사슬을 복구한다 — 끝 해시로만 잡힌다', 14, { kind: 'tamper_last_line' }, 'M0-14');
P('15-head-missing', '끝 해시 파일을 지운다', 14, { kind: 'remove_head' }, 'M0-15');
P('16-counter-lowered', '번호 카운터를 되돌려 결번을 재사용할 길을 연다', 15, { kind: 'lower_counter', key: 'CLM', to: 2 }, 'M0-16');
P('17-unknown-id-shape', '번호 사전에 없는 번호 모양을 쓴다', 16, app(ev('claim.add', claim({ id: 'XYZ-0001' }))), 'M0-17');
P('19-generated-doc-edited', '생성 문서를 손으로 고친다', 18, { kind: 'edit_generated', file: 'data/ledger/STATUS.md' }, 'M0-19');
P('21-revise-without-why', '이유 없이 명제를 고친다', 20, app(ev('claim.revise', { id: 'CLM-0001', revises: 6, set: { text: '조용히 바꿈' } })), 'M0-21');
P('38-external-snapshot-tampered', '동결한 외부 스냅샷을 몰래 고친다', 31, { kind: 'edit_external', path: ext['EXT-0001'].path, find: '원리상 불가', replace: '가름' }, 'M0-38');
P('39-external-snapshot-missing', '동결한 외부 스냅샷 파일을 지운다', 31, { kind: 'remove_external', path: ext['EXT-0001'].path }, 'M0-39');
P('42-judge-disagrees-with-criteria', '기준이 일치라고 말하는데 판정자가 모순이라고 적는다', 37, app(ev('prereg.judge', { id: 'PRE-0001', run: runSeq, verdict: 'contradict', exploratory: true, why: '고정물 — 관측 2297 ≥ 1000 인데 모순이라 적음' })), 'M0-42');
P('43-runner-output-carries-verdict', '실행기 출력에 판결 칸이 들어 있다', 35, app(ev('run.add', { prereg: 'PRE-0001', engine: 'e', input_sha256: ext['EXT-0002'].sha256, output: { cAMP_final: 2297, verdict: 'agree' } })), 'M0-43');
P('44-run-input-not-frozen', '고정하지 않은 입력으로 실행했다고 적는다', 35, app(ev('run.add', { prereg: 'PRE-0001', engine: 'e', input_sha256: '0'.repeat(64), output: { cAMP_final: 1 } })), 'M0-44');
P('45-equivalence-without-margin', "'차이 없음' 을 동등성 여유 없이 주장한다", 34, app(ev('prereg.add', { id: 'PRE-9001', target: 'CLM-0002', kind: 'computational', question: '고정물', engine: 'e', criteria: { metric: 'm', op: 'equivalent', threshold: 0, unit: 'u' }, blind: { achieved: true } })), 'M0-45');
P('46-unblinded-judged-as-verification', '가려지지 않은 예측의 판정을 검증인 것처럼 적는다', 36, app(ev('prereg.judge', { id: 'PRE-0001', run: runSeq, verdict: 'agree', why: '고정물 — exploratory 를 뺌' })), 'M0-46');
P('47-prereg-without-blind-reason', '가려지지 않았다고 적으면서 왜 그런지는 적지 않는다', 34, app(ev('prereg.add', { id: 'PRE-9002', target: 'CLM-0001', kind: 'empirical', question: '고정물', criteria: null, decision_rule: '고정물', blind: { achieved: false } })), 'M0-47');

// ── 새 규칙 40–48 (관측·근거 층) ──────────────────────────────────
P('50-claim-missing-context-key', '경험적 주장의 맥락 칸 하나를 뺀다', 40, app(ev('claim.add', claim({ context: without(ctx, '종') }))));
P('51-claim-bad-layer', '경험적 주장에 어휘 밖 층을 쓴다', 40, app(ev('claim.add', claim({ layer: '확실함' }))));
P('52-claim-bad-type', '어휘 밖 명제 유형', 40, app(ev('claim.add', claim({ type: 'fact' }))));
P('53-obs-bad-kind', '어휘 밖 관측 종류', 41, app(ev('obs.add', measured({ kind: 'computed' }))));
P('54-measured-with-execution', '계산 결과를 실측으로 적는다', 41, app(ev('obs.add', measured({ execution: exec() }))));
P('55-simulated-without-execution', '실행 기록 없는 계산 관측', 41, app(ev('obs.add', without(simulated(), 'execution'))));
P('56-measured-without-source', '어디서 잰 값인지 없는 실측', 41, app(ev('obs.add', measured({ source: null }))));
P('57-exec-input-not-pinned', '계산 입력 해시가 어느 외부 자료와도 맞지 않는다', 41, app(ev('obs.add', hypothetical({ execution: exec({ inputs_status: 'assumed', input_sha256: 'f'.repeat(64) }) }))));
P('58-obs-missing-unit-key', '단위 키가 없다 (null 과 다르다)', 42, app(ev('obs.add', without(measured(), 'unit'))));
P('59-obs-missing-origin-key', '원천의 lot 키가 없다', 42, app(ev('obs.add', measured({ origin: without(measured().origin, 'lot') }))));
P('60-obs-missing-scope-key', '적용 범위 키가 없다', 42, app(ev('obs.add', without(measured(), 'scope'))));
P('61-obs-missing-version-key', '버전 키가 없다', 42, app(ev('obs.add', without(measured(), 'version'))));
P('62-obs-source-unknown-ext', '출처가 없는 외부 자료를 가리킨다', 42, app(ev('obs.add', measured({ source: { ext: 'EXT-0099', locator: 'x' } }))));
P('63-obs-bad-uncertainty-kind', '불확실성 종류가 어휘 밖', 42, app(ev('obs.add', measured({ uncertainty: { kind: 'small' } }))));
P('64-derived-from-missing', '없는 관측에서 파생한다', 43, app(ev('obs.add', measured({ derived_from: ['OBS-0999'] }))));
P('65-derivation-cycle', '파생이 순환한다', 43, app(ev('obs.add', measured({ derived_from: ['OBS-9002'] })), ev('obs.add', measured({ id: 'OBS-9002', derived_from: ['OBS-9001'] }))));
P('66-hypothetical-supports-empirical', '가상 시나리오 값을 경험적 주장의 근거로 건다 (I14)', 44, app(ev('evid.add', { id: 'EVD-9001', obs: 'OBS-0002', claim: 'CLM-0001', stance: 'supports', why: '고정물' })));
P('67-simulated-supports-empirical', '계산 값을 경험적 주장의 근거로 건다 (I14)', 44, app(ev('obs.add', simulated()), ev('evid.add', { id: 'EVD-9001', obs: 'OBS-9001', claim: 'CLM-0001', stance: 'supports', why: '고정물' })));
P('68-hypothetical-supports-approximation', '가상 값을 근사 명제의 근거로 건다', 44, app(ev('claim.add', claim({ type: 'approximation', layer: null, context: undefined })), ev('evid.add', { id: 'EVD-9001', obs: 'OBS-0004', claim: 'CLM-9001', stance: 'supports', why: '고정물' })));
P('69-simulated-with-assumed-inputs', '입력이 가정값인데 simulated 로 적는다 (계산이 근거를 승격)', 45, app(ev('obs.add', simulated({ execution: exec({ inputs_status: 'assumed' }) }))));
P('70-simulated-with-mixed-inputs', '입력 일부만 실측인데 simulated 로 적는다', 45, app(ev('obs.add', simulated({ execution: exec({ inputs_status: 'mixed' }) }))));
P('71-measured-derived-from-hypothetical', '가상 관측에서 파생한 값을 실측으로 적는다', 45, app(ev('obs.add', measured({ derived_from: ['OBS-0002'] }))));
P('72-stochastic-without-seed', '확률론 실행에 seed 가 없다', 46, app(ev('obs.add', hypothetical({ execution: exec({ inputs_status: 'assumed', mode: 'stochastic', seed: null, replicates: 5 }) }))));
P('73-stochastic-without-uncertainty', '확률론 실행인데 퍼짐을 적지 않는다', 46, app(ev('obs.add', hypothetical({ uncertainty: null, execution: exec({ inputs_status: 'assumed', mode: 'stochastic', seed: 1, replicates: 5 }) }))));
P('74-deterministic-with-seed', '결정론 실행에 seed 를 적는다', 46, app(ev('obs.add', hypothetical({ execution: exec({ inputs_status: 'assumed', seed: 7 }) }))));
P('75-stochastic-zero-replicates', '확률론 실행의 반복 수가 0', 46, app(ev('obs.add', hypothetical({ execution: exec({ inputs_status: 'assumed', mode: 'stochastic', seed: 1, replicates: 0 }) }))));
P('76-evid-without-why', '이유 없는 근거 연결', 48, app(ev('evid.add', { id: 'EVD-9001', obs: 'OBS-0001', claim: 'CLM-0001', stance: 'supports', why: '' })));
P('77-evid-bad-stance', '어휘 밖 stance', 48, app(ev('evid.add', { id: 'EVD-9001', obs: 'OBS-0001', claim: 'CLM-0001', stance: 'maybe', why: '고정물' })));
P('78-obs-retract-without-why', '이유 없이 관측을 철회한다', 20, app(ev('obs.retract', { id: 'OBS-0001' })));
P('80-premise-missing', '없는 명제를 전제로 가리킨다', 2, app(ev('claim.add', claim({ premises: ['CLM-0999'] }))));
P('79-ext-unpinned-reference', '판을 고정하지 않은 참조', 31, app(ev('ext.add', { id: 'EXT-9001', mode: 'reference', repo: 'r', commit: 'main', path: 'a.json', sha256: 'a'.repeat(64), root_env: 'X_ROOT' })));

// ── 개별 검사 자리 보강 (engine/verify/mutate_checker.mjs --sites 가 찾은 빈 자리) ──────────
const sha = (t) => createHash('sha256').update(t).digest('hex');
const C40 = 'a'.repeat(40);
const preg = (o = {}) => ({ id: 'PRE-9003', target: 'CLM-0002', kind: 'computational', question: '고정물', engine: 'e', criteria: { metric: 'cAMP_final', op: '>=', threshold: 1000, unit: 'u' }, blind: { achieved: true }, ...o });
const run = (o = {}) => ({ prereg: 'PRE-9003', engine: 'e', input_sha256: ext['EXT-0002'].sha256, output: { cAMP_final: 2297 }, ...o });
const S1 = log.length + 1;   // 덧붙이는 첫 사건의 seq
// 사슬·끝 해시 (13·14)
P('81-log-no-trailing-newline', '로그 끝 줄바꿈을 지운다', 13, { kind: 'raw_log', op: 'no_trailing_newline' });
P('82-log-garbage-line', 'JSON 이 아닌 줄을 끼운다', 13, { kind: 'raw_log', op: 'garbage_line' });
P('83-log-seq-jump', 'seq 를 하나 건너뛴다 (사슬은 맞게)', 13, app({ kind: 'obs.retract', payload: { id: 'OBS-0003', why: '고정물' }, seq_skip: true }));
P('84-log-unknown-kind', '알 수 없는 사건 종류를 사슬에 맞게 끼운다', 13, app(ev('claim.delete', { id: 'CLM-0001' })));
P('85-head-count-mismatch', '끝 해시의 count 만 바꾼다', 14, { kind: 'edit_json', path: 'data/ledger/head.json', set: { count: 99 } });
P('86-head-ledger-name', '끝 해시의 원장 이름을 바꾼다', 14, { kind: 'edit_json', path: 'data/ledger/head.json', set: { ledger: 'other' } });
// 고치기·철회 대상 (20)
P('87-revise-missing-target', '없는 명제를 고친다', 20, app(ev('claim.revise', { id: 'CLM-0999', revises: 6, why: '고정물', set: {} })));
P('88-revise-without-revises', 'revises(대상 seq) 없이 고친다', 20, app(ev('claim.revise', { id: 'CLM-0001', why: '고정물', set: {} })));
P('89-retract-missing-target', '없는 관측을 철회한다', 20, app(ev('obs.retract', { id: 'OBS-0999', why: '고정물' })));
P('90-judge-missing-prereg', '없는 사전등록을 판정한다', 20, app(ev('prereg.judge', { id: 'PRE-0999', run: S1, verdict: 'agree', why: '고정물' })));
// 번호 (1·16)
P('91-dup-obs-id', '관측 번호 재사용', 1, app(ev('obs.add', measured({ id: 'OBS-0001' }))));
P('92-dup-evid-id', '근거 번호 재사용', 1, app(ev('evid.add', { id: 'EVD-0001', obs: 'OBS-0001', claim: 'CLM-0001', stance: 'supports', why: '고정물' })));
P('93-dup-ext-id', '외부 자료 번호 재사용', 1, app(ev('ext.add', { ...ext['EXT-0002'] })));
P('94-dup-prereg-id', '사전등록 번호 재사용', 1, app(ev('prereg.add', preg({ id: 'PRE-0001' }))));
P('95-claim-empty-text', '빈 명제', 1, app(ev('claim.add', claim({ text: ' ' }))));
P('96-namespaces-missing', '번호 사전 파일을 지운다', 16, { kind: 'remove_file', path: 'data/ledger/namespaces.jsonl' });
P('97-bad-shape-obs', '관측 번호 모양이 사전에 없다', 16, app(ev('obs.add', measured({ id: 'OB-1' }))));
P('98-bad-shape-evid', '근거 번호 모양이 사전에 없다', 16, app(ev('evid.add', { id: 'EV-1', obs: 'OBS-0001', claim: 'CLM-0001', stance: 'supports', why: '고정물' })));
P('99-bad-shape-ext', '외부 자료 번호 모양이 사전에 없다', 16, app(ev('ext.add', { ...ext['EXT-0002'], id: 'EX-1' })));
P('100-bad-shape-prereg', '사전등록 번호 모양이 사전에 없다', 16, app(ev('prereg.add', preg({ id: 'PR-1' }))));
// 외부 자료 (31)
const refExt = (o = {}) => ({ id: 'EXT-9001', mode: 'reference', repo: 'r', commit: C40, path: 'a.json', sha256: sha('{"a":1}\n'), root_env: 'X_ROOT', ...o });
P('101-ext-unknown-mode', '외부 자료 mode 가 어휘 밖', 31, app(ev('ext.add', refExt({ mode: 'mirror' }))));
P('102-ext-empty-repo', '외부 자료 repo 가 비었다', 31, app(ev('ext.add', refExt({ repo: '' }))));
P('103-ext-bad-sha', '외부 자료 sha256 이 64자리가 아니다', 31, app(ev('ext.add', refExt({ sha256: 'abc' }))));
P('104-snapshot-not-json', '해시는 맞지만 JSON 이 아닌 스냅샷', 31, { kind: 'multi', steps: [{ kind: 'write_file', path: 'data/ledger/ext/EXT-9001.json', content: 'not json\n' }, app(ev('ext.add', { id: 'EXT-9001', mode: 'snapshot', repo: 'r', commit: C40, path: 'data/ledger/ext/EXT-9001.json', sha256: sha('not json\n') }))] });
const snapBody = JSON.stringify({ source: { commit: 'b'.repeat(40) }, files: {} }) + '\n';
P('105-snapshot-commit-mismatch', '스냅샷 안의 commit 이 사건과 다르다', 31, { kind: 'multi', steps: [{ kind: 'write_file', path: 'data/ledger/ext/EXT-9001.json', content: snapBody }, app(ev('ext.add', { id: 'EXT-9001', mode: 'snapshot', repo: 'r', commit: C40, path: 'data/ledger/ext/EXT-9001.json', sha256: sha(snapBody) }))] });
P('106-reference-absolute-path', '참조 path 가 절대 경로', 31, app(ev('ext.add', refExt({ path: '/etc/passwd' }))), undefined, { X_ROOT: '${W}/ref' });
P('107-reference-without-root-env', '참조에 root_env 가 없다', 31, app(ev('ext.add', refExt({ root_env: undefined }))));
P('108-reference-file-missing', '참조 파일이 사본에 없다', 31, app(ev('ext.add', refExt())), undefined, { X_ROOT: '${W}/ref' });
P('109-reference-sha-mismatch', '참조 사본이 고정한 판과 다르다', 31, { kind: 'multi', steps: [{ kind: 'write_file', path: 'ref/a.json', content: '{"a":2}\n' }, app(ev('ext.add', refExt()))] }, undefined, { X_ROOT: '${W}/ref' });
// 상태 저장·명제 (7·40)
P('110-obs-stored-status', '관측에 검증 상태를 저장한다', 7, app(ev('obs.add', measured({ verified: true }))));
P('111-empirical-without-context', '경험적 주장에 context 가 없다', 40, app(ev('claim.add', claim({ context: undefined }))));
P('112-nonempirical-bad-layer', '가설에 어휘 밖 층', 40, app(ev('claim.add', claim({ type: 'hypothesis', layer: '해석', context: undefined }))));
// 근거 연결 (48)
P('113-evid-missing-obs', '없는 관측을 근거로 건다', 48, app(ev('evid.add', { id: 'EVD-9001', obs: 'OBS-0999', claim: 'CLM-0001', stance: 'supports', why: '고정물' })));
P('114-evid-missing-claim', '없는 명제에 근거를 건다', 48, app(ev('evid.add', { id: 'EVD-9001', obs: 'OBS-0001', claim: 'CLM-0999', stance: 'supports', why: '고정물' })));
// 실행 (35)
P('115-run-missing-prereg', '없는 사전등록의 실행', 35, app(ev('run.add', run({ prereg: 'PRE-0999' }))));
P('116-run-before-prereg', '실행이 사전등록보다 앞선다', 35, app(ev('run.add', run()), ev('prereg.add', preg())));
P('117-run-empty-engine', '실행 engine 이 비었다', 35, app(ev('prereg.add', preg()), ev('run.add', run({ engine: '' }))));
P('118-run-output-not-object', '실행 output 이 객체가 아니다', 35, app(ev('prereg.add', preg()), ev('run.add', run({ output: 2297 }))));
// 사전등록 (34)
P('119-prereg-bad-kind', '사전등록 kind 가 어휘 밖', 34, app(ev('prereg.add', preg({ kind: 'guess' }))));
P('120-prereg-empty-question', '사전등록 question 이 비었다', 34, app(ev('prereg.add', preg({ question: '' }))));
P('121-prereg-without-blind', 'blind 키가 없다', 34, app(ev('prereg.add', preg({ blind: undefined }))));
P('122-prereg-blind-not-bool', 'blind.achieved 가 참거짓이 아니다', 34, app(ev('prereg.add', preg({ blind: { achieved: 'yes' } }))));
P('123-prereg-target-missing', '없는 대상을 사전등록한다', 34, app(ev('prereg.add', preg({ target: 'CLM-0999' }))));
P('124-prereg-without-criteria-key', 'criteria 키가 없다', 34, app(ev('prereg.add', preg({ criteria: undefined }))));
P('125-prereg-empty-metric', 'criteria.metric 이 비었다', 34, app(ev('prereg.add', preg({ criteria: { metric: '', op: '>=', threshold: 1, unit: 'u' } }))));
P('126-prereg-bad-op', 'criteria.op 가 어휘 밖', 34, app(ev('prereg.add', preg({ criteria: { metric: 'm', op: '~', threshold: 1, unit: 'u' } }))));
P('127-prereg-empty-unit', 'criteria.unit 이 비었다', 34, app(ev('prereg.add', preg({ criteria: { metric: 'm', op: '>=', threshold: 1, unit: '' } }))));
P('128-prereg-between-without-bounds', 'between 인데 low/high 가 없다', 34, app(ev('prereg.add', preg({ criteria: { metric: 'm', op: 'between', unit: 'u' } }))));
P('129-prereg-threshold-not-number', 'threshold 가 숫자가 아니다', 34, app(ev('prereg.add', preg({ criteria: { metric: 'm', op: '>=', threshold: '1000', unit: 'u' } }))));
P('130-prereg-null-criteria-no-rule', '기준도 결정 규칙도 없다', 34, app(ev('prereg.add', preg({ criteria: null }))));
P('131-prereg-computational-without-engine', '계산 사전등록에 engine 이 없다', 34, app(ev('prereg.add', preg({ engine: undefined }))));
// 판정 (36)
P('132-judge-unknown-verdict', '판정 verdict 가 어휘 밖', 36, app(ev('prereg.judge', { id: 'PRE-0001', run: log.find((e) => e.kind === 'run.add').seq, verdict: 'probably', exploratory: true, why: '고정물' })));
P('133-judge-empty-why', '판정 why 가 비었다', 36, app(ev('prereg.judge', { id: 'PRE-0001', run: log.find((e) => e.kind === 'run.add').seq, verdict: 'agree', exploratory: true, why: '' })));
P('134-judge-blinded-marked-exploratory', '가려진 사전등록의 판정을 탐색으로 적는다', 36, app(ev('prereg.add', preg()), ev('run.add', run()), ev('prereg.judge', { id: 'PRE-9003', run: S1 + 1, verdict: 'agree', exploratory: true, why: '고정물' })));
P('135-judge-run-missing', '없는 실행을 판정한다', 36, app(ev('prereg.judge', { id: 'PRE-0001', run: 999, verdict: 'agree', exploratory: true, why: '고정물' })));
P('136-judge-other-preregs-run', '다른 사전등록의 실행으로 판정한다', 36, app(ev('prereg.add', preg()), ev('run.add', run()), ev('prereg.judge', { id: 'PRE-0001', run: S1 + 1, verdict: 'agree', exploratory: true, why: '고정물' })));
P('137-judge-before-run', '판정이 실행보다 앞선다', 36, app(ev('prereg.judge', { id: 'PRE-0001', run: S1 + 1, verdict: 'agree', exploratory: true, why: '고정물' }), ev('run.add', run({ prereg: 'PRE-0001' }))));
// 카운터 (15)
P('138-counter-key-missing', '쓰인 번호의 카운터 칸이 없다', 15, { kind: 'edit_json', path: 'data/ledger/meta.json', unset: ['next.OBS'] });
P('139-meta-missing', '카운터 파일을 지운다', 15, { kind: 'remove_file', path: 'data/ledger/meta.json' });
// 관측 계약 형식 (41·42·43)
P('140-obs-origin-not-object', 'origin 이 객체가 아니다', 42, app(ev('obs.add', measured({ origin: 'lab-A' }))));
P('141-obs-conditions-not-object', 'conditions 가 객체가 아니다', 42, app(ev('obs.add', measured({ conditions: '25C' }))));
P('142-obs-unit-not-string', 'unit 이 문자열이 아니다', 42, app(ev('obs.add', measured({ unit: 3 }))));
P('143-obs-version-not-string', 'version 이 문자열이 아니다', 42, app(ev('obs.add', measured({ version: 1 }))));
P('144-obs-scope-not-object', 'scope 가 객체가 아니다', 42, app(ev('obs.add', measured({ scope: '전부' }))));
P('145-obs-source-malformed', 'source 에 ext 가 없다', 42, app(ev('obs.add', measured({ source: { locator: 'x' } }))));
P('146-obs-derived-not-array', 'derived_from 이 배열이 아니다', 43, app(ev('obs.add', measured({ derived_from: 'OBS-0001' }))));
P('147-exec-bad-mode', 'execution.mode 가 어휘 밖', 41, app(ev('obs.add', hypothetical({ execution: exec({ inputs_status: 'assumed', mode: 'quantum' }) }))));
P('148-exec-empty-engine', 'execution.engine 이 비었다', 41, app(ev('obs.add', hypothetical({ execution: exec({ inputs_status: 'assumed', engine: '' }) }))));
P('149-exec-bad-inputs-status', 'execution.inputs_status 가 어휘 밖', 41, app(ev('obs.add', hypothetical({ execution: exec({ inputs_status: 'probably-measured' }) }))));

// ── 수용 고정물: 규칙이 너무 조여 정당한 기록을 막지 않는가 ────────────
const A = [];
const OK = (file, name, events) => A.push({ file, name, events });
OK('a1-measured-all-null-origin', '원천 칸이 모두 null 인 실측 (모른다는 기록)', [ev('obs.add', measured({ origin: { group: null, dataset: null, instrument: null, lot: null, sample: null, method_class: null }, unit: null, uncertainty: null, version: null, scope: null }))]);
OK('a2-simulated-measured-inputs-for-approximation', '실측 입력 계산 값을 근사 명제의 근거로', [ev('obs.add', simulated()), ev('claim.add', claim({ type: 'approximation', layer: null, context: undefined })), ev('evid.add', { id: 'EVD-9001', obs: 'OBS-9001', claim: 'CLM-9001', stance: 'supports', why: '고정물' })]);
OK('a3-hypothetical-derived-from-measured', '실측에서 파생한 가상 값 (지위 하강은 허용)', [ev('obs.add', hypothetical({ derived_from: ['OBS-0001'] }))]);
OK('a4-measured-contradicts-hypothesis', '실측이 가설을 반박하는 연결', [ev('evid.add', { id: 'EVD-9001', obs: 'OBS-0001', claim: 'CLM-0002', stance: 'contradicts', why: '고정물' })]);
OK('a5-obs-retract-with-why', '이유 있는 철회', [ev('obs.retract', { id: 'OBS-0003', why: '고정물 — 재실행으로 대체' })]);

// ── 기대 고정물: 계산되는 값이 맞는가 (원천 닫힘·독립 원천 구간·근거 상태) ──
const X = [];
const EX = (file, name, events, query, expect) => X.push({ file, name, events, query, expect });
EX('x1-foundation-closure', '파생의 원천을 끝까지 따라간다', [
  ev('obs.add', measured({ id: 'OBS-9001', derived_from: ['OBS-0001'] })),
  ev('obs.add', hypothetical({ id: 'OBS-9002', derived_from: ['OBS-9001', 'OBS-0002'] })),
], { cmd: 'foundation', ids: ['OBS-9002'] }, { roots: ['OBS-0001', 'OBS-0002'], independent: { known: 2, max: 2, min: 2, unknown: 0 } });
EX('x2-shared-dataset-not-independent', '같은 데이터셋의 두 관측은 독립 원천 1개', [
  ev('obs.add', measured({ id: 'OBS-9001' })),
  ev('obs.add', measured({ id: 'OBS-9002', origin: { group: 'lab-B', dataset: 'ds-1', instrument: null, lot: null, sample: 's-2', method_class: 'assay' } })),
], { cmd: 'foundation', ids: ['OBS-9001', 'OBS-9002'] }, { roots: ['OBS-9001', 'OBS-9002'], independent: { known: 1, max: 1, min: 1, unknown: 0 } });
EX('x3-unknown-origin-interval', '원천 미상은 구간으로 [min, max]', [
  ev('obs.add', measured({ id: 'OBS-9001' })),
  ev('obs.add', measured({ id: 'OBS-9002', origin: { group: null, dataset: null, instrument: null, lot: null, sample: null, method_class: null } })),
], { cmd: 'foundation', ids: ['OBS-9001', 'OBS-9002'] }, { roots: ['OBS-9001', 'OBS-9002'], independent: { known: 1, max: 2, min: 1, unknown: 1 } });
EX('x5-one-raw-two-derived', '원자료 하나에서 파생 둘 — 독립 원천은 1개', [
  ev('obs.add', measured({ id: 'OBS-9001', derived_from: ['OBS-0001'] })),
  ev('obs.add', measured({ id: 'OBS-9002', derived_from: ['OBS-0001'] })),
], { cmd: 'foundation', ids: ['OBS-9001', 'OBS-9002'] }, { roots: ['OBS-0001'], independent: { known: 1, max: 1, min: 1, unknown: 0 } });
EX('x6-same-lot-different-sample', '같은 로트의 다른 시료 — 토대 공유로 독립 원천 1개 (I06)', [
  ev('obs.add', measured({ id: 'OBS-9001', origin: { group: 'lab-A', dataset: 'ds-1', instrument: null, lot: 'L7', sample: 's-1', method_class: 'assay' } })),
  ev('obs.add', measured({ id: 'OBS-9002', origin: { group: 'lab-B', dataset: 'ds-2', instrument: null, lot: 'L7', sample: 's-2', method_class: 'assay' } })),
], { cmd: 'foundation', ids: ['OBS-9001', 'OBS-9002'] }, { roots: ['OBS-9001', 'OBS-9002'], independent: { known: 1, max: 1, min: 1, unknown: 0 } });
EX('x7-transitive-sharing', '공유는 전이된다: A·B 는 로트, B·C 는 기기를 공유 → 독립 원천 1개', [
  ev('obs.add', measured({ id: 'OBS-9001', origin: { group: null, dataset: null, instrument: 'I-1', lot: null, sample: 's-1', method_class: null } })),
  ev('obs.add', measured({ id: 'OBS-9002', origin: { group: null, dataset: null, instrument: null, lot: 'L-1', sample: 's-3', method_class: null } })),
  ev('obs.add', measured({ id: 'OBS-9003', origin: { group: null, dataset: null, instrument: 'I-1', lot: 'L-1', sample: 's-2', method_class: null } })),
], { cmd: 'foundation', ids: ['OBS-9001', 'OBS-9002', 'OBS-9003'] }, { roots: ['OBS-9001', 'OBS-9002', 'OBS-9003'], independent: { known: 1, max: 1, min: 1, unknown: 0 } });
EX('x4-empirical-without-measured', '경험적 주장에 실측 근거가 없으면 상태가 그렇게 계산된다', [
  ev('claim.add', claim({ id: 'CLM-9001' })),
  ev('obs.add', measured({ id: 'OBS-9001' })),
  ev('evid.add', { id: 'EVD-9001', obs: 'OBS-9001', claim: 'CLM-9001', stance: 'supports', why: '고정물' }),
  ev('obs.retract', { id: 'OBS-9001', why: '고정물 — 시료 오염' }),
], { cmd: 'read', id: 'CLM-9001', field: 'evidence.verdict' }, 'no-evidence');

// ── WP3 정당화·대안 판별 (규칙 50–57, 불변식 I01–I20, 원문 사례 3개) ─────────
const ASOF = '2026-12-20';
const pre = (ref, role = '관측·추정', o = {}) => ({ ref, role, ...o });
const pth = (id, target, premises, o = {}) => ({ id, target, premises: premises.map((p) => (typeof p === 'string' ? pre(p) : p)), link: { kind: 'causal', warrant: '고정물 보증' }, joint: null, sufficiency: null, context: null, ...o });
const asm = (id, subject, value, o = {}) => ({ id, subject, value, criterion: '고정물 기준', by: '검토자-A', why: '고정물', asof: ASOF, ...o });
const sP = (path, ref) => ({ kind: 'premise', path, ref });
const sL = (path) => ({ kind: 'link', path });
const sS = (path) => ({ kind: 'sufficiency', path });
const sJ = (path) => ({ kind: 'joint', path });
const alt = (id, path, mimic, o = {}) => ({ id, target: { path }, text: '고정물 대안', mimic: { value: mimic, why: '고정물' }, shared: { value: '아니오', why: '고정물' }, source: '사람', ...o });
const dsc = (id, a, result, o = {}) => ({ id, alt: a, controls: ['OBS-9002'], result, criterion: '고정물 기준', by: '검토자-A', why: '고정물', ...o });
const ovr = (id, target, o = {}) => ({ id, target, by: '검토자-A', why: '고정물 — 임시로 진행', asof: ASOF, ...o });
const org = (k) => ({ group: `lab-${k}`, dataset: `ds-${k}`, instrument: `inst-${k}`, lot: `lot-${k}`, sample: `s-${k}`, method_class: 'assay' });
// 한 경로를 모두 심사해 '예'로 만드는 묶음: 전제(각각 허용)·링크(적용 가능)·충분성(성립)·공동 조건(전제 둘 이상일 때)
let asmN = 0;
const nextAsm = () => `ASM-${String(9001 + asmN++).padStart(4, '0')}`;
const vetted = (path, target, premises, o = {}, premValue = {}) => {
  const p = pth(path, target, premises, o);
  const out = [ev('path.add', p)];
  for (const x of p.premises) out.push(ev('assess.add', asm(nextAsm(), sP(path, x.ref), premValue[x.ref] ?? '허용', premValue[x.ref + ':o'] || {})));
  out.push(ev('assess.add', asm(nextAsm(), sL(path), '적용 가능')));
  out.push(ev('assess.add', asm(nextAsm(), sS(path), '성립')));
  if (p.premises.length > 1) out.push(ev('assess.add', asm(nextAsm(), sJ(path), '성립')));
  return out;
};
const WX = (file, name, build, query, expect) => { asmN = 0; X.push({ file, name, events: build(), query, expect }); };
const WP = (file, name, rule, build) => { asmN = 0; P(file, name, rule, app(...build())); };
const obsA = () => ev('obs.add', measured({ id: 'OBS-9001', origin: org('A') }));
const obsB = () => ev('obs.add', measured({ id: 'OBS-9002', origin: org('B') }));
const c1 = (o = {}) => ev('claim.add', claim({ id: 'CLM-9001', ...o }));
const c2 = (o = {}) => ev('claim.add', claim({ id: 'CLM-9002', ...o }));
const ctxQ = (o) => ({ ...clone(ctx), ...o });

// I01: 결과 방향(근거 연결의 지지·반박)은 전제 적격성을 바꾸지 않는다 — 47 §4.1 A–D 네 칸
for (const [tag, elig, stance, want] of [['a', '허용', 'supports', '예'], ['b', '허용', 'contradicts', '예'], ['c', '부적격', 'supports', '아니오'], ['d', '부적격', 'contradicts', '아니오']])
  WX(`I01${tag}-result-direction-vs-eligibility`, `I01 ${elig} 전제 × 결과 ${stance} → 전제 값 ${want}`, () => [c1(), obsA(), obsB(),
    ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001'], {}, { 'OBS-9001': elig }),
    ev('evid.add', { id: 'EVD-9001', obs: 'OBS-9002', claim: 'CLM-9001', stance, why: '고정물 — 결과' })],
  { cmd: 'status', id: 'CLM-9001', field: 'paths.0.premises.0.value' }, want);
WX('I02-ineligible-premise-no-support', 'I02 부적격 전제 경로는 결과가 맞아도 지지 못한다', () => [c1(), obsA(), obsB(),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001'], {}, { 'OBS-9001': '부적격' }),
  ev('evid.add', { id: 'EVD-9001', obs: 'OBS-9002', claim: 'CLM-9001', stance: 'supports', why: '고정물 — 결과는 맞음' })],
{ cmd: 'status', id: 'CLM-9001', field: 'status' }, '지지 없음');
WX('I02b-result-record-kept', 'I02 결과 기록은 그대로 남는다 (근거 연결 상태)', () => [c1(), obsA(), obsB(),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001'], {}, { 'OBS-9001': '부적격' }),
  ev('evid.add', { id: 'EVD-9001', obs: 'OBS-9002', claim: 'CLM-9001', stance: 'supports', why: '고정물 — 결과는 맞음' })],
{ cmd: 'read', id: 'CLM-9001', field: 'evidence.verdict' }, 'evidence-linked');
WX('I03-unknown-propagates-as-pending', 'I03 링크 판정이 없는 상류 보류가 하류로 보류 전파', () => [c1(), c2({ layer: '효과' }), obsA(),
  ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('assess.add', asm('ASM-8001', sP('PTH-9001', 'OBS-9001'), '허용')), ev('assess.add', asm('ASM-8002', sS('PTH-9001'), '성립')),
  ...vetted('PTH-9002', 'CLM-9002', [pre('CLM-9001', '관측·추정')])],
{ cmd: 'status', id: 'CLM-9002', field: 'status' }, '보류');
WX('I03b-pending-not-false', 'I03 보류는 지지 없음(아니오)으로 바뀌지 않는다 — 이유에 판정 없음', () => [c1(), obsA(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001']))],
{ cmd: 'status', id: 'CLM-9001', field: 'reasons.0.why' }, ['전제 OBS-9001(관측·추정): 적격성 판정 없음', '링크(causal): 링크 판정 없음', '충분성: 충분성 판정 없음']);
const approxChain = (condWhy) => [ev('obs.add', simulated({ id: 'OBS-9003' })), ev('claim.add', claim({ id: 'CLM-9003', type: 'approximation', layer: null, context: undefined })),
  ...vetted('PTH-9003', 'CLM-9003', [pre('OBS-9003', '모형·근사')]), c1(), obsA(),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001', pre('CLM-9003', '모형·근사')], {}, { 'CLM-9003': '조건부', 'CLM-9003:o': { why: condWhy } })];
WX('I04-approximation-within-range', 'I04 근사는 모형·근사 역할로 범위 조건을 달고만 쓰인다', () => approxChain('범위 0–10 nM 안에서만'),
  { cmd: 'status', id: 'CLM-9001', field: 'reasons.0.conditions' }, ['조건부: 범위 0–10 nM 안에서만']);
WX('I05-independent-path-keeps-claim', 'I05 P1 철회로 경로 A 가 막혀도 독립·충분한 경로 B 가 Q 를 유지', () => [c1(), obsA(), obsB(),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), ...vetted('PTH-9002', 'CLM-9001', ['OBS-9002']),
  ev('obs.retract', { id: 'OBS-9001', why: '고정물 — 시료 오염' })],
{ cmd: 'status', id: 'CLM-9001', field: 'status' }, '범위 있는 지지');
WX('I05b-blocked-path-reason', 'I05 막힌 경로 A 는 이유와 함께 아니오', () => [c1(), obsA(), obsB(),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), ...vetted('PTH-9002', 'CLM-9001', ['OBS-9002']),
  ev('obs.retract', { id: 'OBS-9001', why: '고정물 — 시료 오염' })],
{ cmd: 'status', id: 'CLM-9001', field: 'paths.0.value' }, '아니오');
WX('I06-shared-lot-not-independent', 'I06 같은 로트 L1 을 쓴 두 경로는 독립 대안이 아니다', () => [c1(),
  ev('obs.add', measured({ id: 'OBS-9001', origin: { ...org('A'), lot: 'L1' } })), ev('obs.add', measured({ id: 'OBS-9002', origin: { ...org('B'), lot: 'L1' } })),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), ...vetted('PTH-9002', 'CLM-9001', ['OBS-9002'])],
{ cmd: 'independent', ids: ['PTH-9001', 'PTH-9002'], field: 'value' }, '아니오');
WX('I06b-distinct-origins-independent', 'I06 대조: 원천이 모두 다르면 독립', () => [c1(), obsA(), obsB(),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), ...vetted('PTH-9002', 'CLM-9001', ['OBS-9002'])],
{ cmd: 'independent', ids: ['PTH-9001', 'PTH-9002'], field: 'value' }, '예');
const transfer = (tw) => [obsA(), c2({ context: ctxQ({ 관심량: '혈장 농도' }) }), ...vetted('PTH-9002', 'CLM-9002', ['OBS-9001']),
  c1({ layer: '효과', context: ctxQ({ 관심량: '분비량' }) }), ...vetted('PTH-9001', 'CLM-9001', [pre('CLM-9002', '관측·추정')], {}, tw ? { 'CLM-9002:o': { transfer_why: tw } } : {})];
WX('I07-context-transfer-blocked', 'I07 농도 근거 → 분비량 주장: 이전 판정 없으면 보류', () => transfer(null), { cmd: 'status', id: 'CLM-9001', field: 'status' }, '보류');
WX('I07b-context-transfer-justified', 'I07 이전 판정(transfer_why)이 있으면 지지', () => transfer('청소율 측정으로 농도→분비량 환산 근거 확인'), { cmd: 'status', id: 'CLM-9001', field: 'status' }, '범위 있는 지지');
WX('I08-bad-link-no-support', 'I08 전제가 적격이어도 링크가 잘못된 연결이면 지지 못한다 (검량 적합 → 인과)', () => [c1({ layer: '효과' }), obsA(),
  ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('assess.add', asm('ASM-8001', sP('PTH-9001', 'OBS-9001'), '허용')),
  ev('assess.add', asm('ASM-8002', sL('PTH-9001'), '잘못된 연결', { why: '검량선 적합은 인과를 말하지 않는다' })), ev('assess.add', asm('ASM-8003', sS('PTH-9001'), '성립'))],
{ cmd: 'status', id: 'CLM-9001', field: 'status' }, '지지 없음');
WX('I10-circular-support', 'I10 P→Q, Q→P 만 있으면 둘 다 지지 없음 (최소 고정점)', () => [c1(), c2(),
  ...vetted('PTH-9001', 'CLM-9001', [pre('CLM-9002', '관측·추정')]), ...vetted('PTH-9002', 'CLM-9002', [pre('CLM-9001', '관측·추정')])],
{ cmd: 'status', id: 'CLM-9001', field: 'status' }, '지지 없음');
WX('I10b-circle-with-ground', 'I10 대조: 순환에 독립 근거 하나가 들어오면 둘 다 지지', () => [c1(), c2(), obsA(),
  ...vetted('PTH-9001', 'CLM-9001', [pre('CLM-9002', '관측·추정')]), ...vetted('PTH-9002', 'CLM-9002', [pre('CLM-9001', '관측·추정')]), ...vetted('PTH-9003', 'CLM-9002', ['OBS-9001'])],
{ cmd: 'status', id: 'CLM-9001', field: 'status' }, '범위 있는 지지');
WX('I11-eligibility-not-transitive', 'I11 P→Q 적격이어도 P 를 R 에 직접 쓰는 경로는 따로 심사해야 한다', () => [c1(), c2({ layer: '효과' }), obsA(),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), ev('path.add', pth('PTH-9002', 'CLM-9002', ['OBS-9001']))],
{ cmd: 'status', id: 'CLM-9002', field: 'status' }, '보류');
WX('I12-derived-copies-not-independent', 'I12 같은 원자료의 두 처리본은 두 번 세지 않는다', () => [c1(),
  ev('obs.add', measured({ id: 'OBS-9001', derived_from: ['OBS-0001'] })), ev('obs.add', measured({ id: 'OBS-9002', derived_from: ['OBS-0001'] })),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), ...vetted('PTH-9002', 'CLM-9001', ['OBS-9002'])],
{ cmd: 'independent', ids: ['PTH-9001', 'PTH-9002'], field: 'value' }, '아니오');
const base15 = () => [c1({ layer: '효과' }), c2({ layer: '효과' }), obsA(), obsB(), ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001'])];
WX('I15a-undercut-blocks-link-only', 'I15 undercut 은 링크만 막는다 → 보류 (부정 아님)', () => [...base15(), ...vetted('PTH-9002', 'CLM-9002', ['OBS-9002']),
  ev('defeat.add', { id: 'DEF-9001', kind: 'undercut', target: { path: 'PTH-9001' }, via: 'PTH-9002' })],
{ cmd: 'status', id: 'CLM-9001', field: 'status' }, '보류');
WX('I15b-rebut-unreviewed-pending', 'I15 심사 안 된 반대 경로의 rebut 은 반영하지 않는다', () => [...base15(), ev('path.add', pth('PTH-9002', 'CLM-9002', ['OBS-9002'])),
  ev('defeat.add', { id: 'DEF-9001', kind: 'rebut', target: 'CLM-9001', via: 'PTH-9002' })],
{ cmd: 'status', id: 'CLM-9001', field: 'status' }, '범위 있는 지지');
WX('I15c-rebut-reviewed-conflict', 'I15 심사된 반대 경로의 rebut 은 상충', () => [...base15(), ...vetted('PTH-9002', 'CLM-9002', ['OBS-9002']),
  ev('defeat.add', { id: 'DEF-9001', kind: 'rebut', target: 'CLM-9001', via: 'PTH-9002' })],
{ cmd: 'status', id: 'CLM-9001', field: 'status' }, '상충');
const layered = (extra = () => [], altO = {}) => [c1({ layer: '관찰' }), c2({ layer: '기전' }), obsA(), obsB(), ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']),
  ...vetted('PTH-9002', 'CLM-9002', [pre('CLM-9001', '관측·추정')]), ev('alt.add', alt('ALT-9001', 'PTH-9002', '예', { text: '매트릭스 간섭', ...altO })), ...extra()];
WX('I17a-open-alternative-caps-ceiling', 'I17 흉내 가능·대조군 없는 대안이 남으면 상한은 관찰', () => layered(), { cmd: 'ceiling', id: 'CLM-9002', field: 'ceiling' }, '관찰');
WX('I17b-alternative-named-as-reason', 'I17 상한 보고서에 막은 대안이 이유로 나온다', () => layered(), { cmd: 'ceiling', id: 'CLM-9002', field: 'above.0.blocking_alternatives.0.alt' }, 'ALT-9001');
WX('I17c-spike-recovery-resolves', 'I17 스파이크 회수 대조군이 가르면 상한이 기전으로', () => layered(() => [ev('disc.add', dsc('DSC-9001', 'ALT-9001', '가름', { controls: ['OBS-9002'] }))]), { cmd: 'ceiling', id: 'CLM-9002', field: 'ceiling' }, '기전');
WX('I17d-cannot-discriminate-stays', 'I17 판별 결과가 가를 수 없음이면 그대로 관찰', () => layered(() => [ev('disc.add', dsc('DSC-9001', 'ALT-9001', '가를 수 없음', { numbers: { delta: 0.1, sigma: 0.2 } }))]), { cmd: 'ceiling', id: 'CLM-9002', field: 'ceiling' }, '관찰');
WX('I17e-numbers-discriminate', 'I17 수치 판별 |Δ| > z·σ 와 일치하는 가름', () => layered(() => [ev('disc.add', dsc('DSC-9001', 'ALT-9001', '가름', { numbers: { delta: 1.0, sigma: 0.2 } }))]), { cmd: 'ceiling', id: 'CLM-9002', field: 'ceiling' }, '기전');
WX('I19a-shared-error-without-cancel', 'I19 공통 오류 넘김에 상쇄 조건 판정이 없으면 보류 → 상한 관찰', () => layered(() => [], { mimic: { value: '예', why: '고정물' }, shared: { value: '예', why: '두 군 모두 같은 완충액' } }), { cmd: 'ceiling', id: 'CLM-9002', field: 'ceiling' }, '관찰');
WX('I19b-shared-error-with-cancel', 'I19 상쇄 조건 판정이 성립이면 넘김 → 상한 기전', () => layered(() => [ev('assess.add', asm('ASM-8001', { kind: 'cancel', alt: 'ALT-9001' }, '성립', { why: '완충액 효과가 가법적이고 두 군 동일 농도' }))], { shared: { value: '예', why: '두 군 모두 같은 완충액' } }), { cmd: 'ceiling', id: 'CLM-9002', field: 'ceiling' }, '기전');
const pend20 = () => [c1(), c2({ layer: '효과' }), obsA(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('assess.add', asm('ASM-8001', sP('PTH-9001', 'OBS-9001'), '허용')), ev('assess.add', asm('ASM-8002', sS('PTH-9001'), '성립')),
  ...vetted('PTH-9002', 'CLM-9002', [pre('CLM-9001', '관측·추정')]), ev('override.add', ovr('OVR-9001', 'CLM-9001'))];
WX('I20a-override-supports-with-flag', 'I20 넘긴 결론은 지지로 계산되고 넘김이 표시된다', pend20, { cmd: 'status', id: 'CLM-9001', field: 'overridden' }, ['OVR-9001']);
WX('I20b-override-flag-propagates', 'I20 넘긴 결론에 기댄 하위 결론에도 넘김 표시가 따라간다', pend20, { cmd: 'status', id: 'CLM-9002', field: 'overridden' }, ['OVR-9001']);
WX('R1-review-queue-order', '검토 순서: 흉내 예 대안 → 흉내 전제 → 흉내 보류 대안 → 나머지 → 망가짐 전제 → 해결된 대안', () => [c1(), obsA(), obsB(), ev('obs.add', measured({ id: 'OBS-9003', origin: org('C') })),
  ...vetted('PTH-9001', 'CLM-9001', [pre('OBS-9001', '관측·추정', { if_wrong: '흉내' }), pre('OBS-9002', '관측·추정', { if_wrong: '망가짐' }), 'OBS-9003']),
  ev('alt.add', alt('ALT-9001', 'PTH-9001', '예')), ev('alt.add', alt('ALT-9002', 'PTH-9001', '보류')), ev('alt.add', alt('ALT-9003', 'PTH-9001', '아니오'))],
{ cmd: 'review', id: 'CLM-9001', field: 'order' }, ['ALT-9001@PTH-9001', 'OBS-9001@PTH-9001', 'ALT-9002@PTH-9001', 'OBS-9003@PTH-9001', 'OBS-9002@PTH-9001', 'ALT-9003@PTH-9001']);
// 원문 사례 (CORE_ENGINE 9.2)
const enzyme = () => [c1({ layer: '관찰', text: '효소 활성이 50% 감소했다.' }), c2({ layer: '기전', text: 'X 가 효소에 결합해 억제했다.' }), obsA(),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), ...vetted('PTH-9002', 'CLM-9002', [pre('CLM-9001', '관측·추정')], { link: { kind: 'abductive', warrant: '활성 감소는 결합 억제로 설명된다' } }),
  ev('alt.add', alt('ALT-9001', 'PTH-9002', '예', { text: 'X 가 반응물과 반응' })), ev('alt.add', alt('ALT-9002', 'PTH-9002', '예', { text: 'X 가 응집을 일으킴' })), ev('alt.add', alt('ALT-9003', 'PTH-9002', '예', { text: 'X 가 효소를 산화' }))];
WX('origcase-1a-enzyme-ceiling', '원문 5-1 효소 50% 감소: 관찰은 지지, 대안 3개를 가를 대조군이 없어 상한 관찰', enzyme, { cmd: 'ceiling', id: 'CLM-9002', field: 'ceiling' }, '관찰');
WX('origcase-1b-enzyme-three-alternatives', '원문 5-1: 막은 대안 3개가 모두 이유로 나온다', enzyme, { cmd: 'ceiling', id: 'CLM-9002', field: 'above.0.blocking_alternatives.2.text' }, 'X 가 효소를 산화');
const nadh = () => [c1({ layer: '판독값', text: 'NADH 흡광 감소의 겉보기 속도는 1.068 min⁻¹ 이다.' }), c2({ layer: '효과', text: '이 효소의 kcat 은 1.068 min⁻¹ 이다.' }), obsA(),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001'], { link: { kind: 'measurement', warrant: '흡광 기울기 = 겉보기 속도' } }),
  ev('path.add', pth('PTH-9002', 'CLM-9002', [pre('CLM-9001', '관측·추정')], { link: { kind: 'deductive', warrant: '포화 조건에서 겉보기 속도 = kcat·[E]' } })),
  ev('assess.add', asm('ASM-8001', sP('PTH-9002', 'CLM-9001'), '허용')), ev('assess.add', asm('ASM-8002', sL('PTH-9002'), '미해결', { why: '기질 포화 확인이 없다' })), ev('assess.add', asm('ASM-8003', sS('PTH-9002'), '성립'))];
WX('origcase-2a-nadh-apparent-supported', '원문 02 NADH: 겉보기 속도 주장은 지지', nadh, { cmd: 'status', id: 'CLM-9001', field: 'status' }, '범위 있는 지지');
WX('origcase-2b-nadh-kcat-pending', '원문 02 NADH: kcat 주장은 링크 조건(기질 포화) 미충족으로 보류', nadh, { cmd: 'status', id: 'CLM-9002', field: 'paths.0.link.value' }, '미해결');
WX('origcase-3-simulator-context', '원문 부록 1 시뮬레이터: 모형 장면의 계산값이 세포 농도 맥락으로 이전되지 않는다', () => [ev('obs.add', simulated({ id: 'OBS-9003' })),
  ev('claim.add', claim({ id: 'CLM-9003', type: 'approximation', layer: null, context: ctxQ({ 시료_매트릭스: '시뮬레이터 장면', 관심량: 'GTP 고갈 시각' }) })), ...vetted('PTH-9003', 'CLM-9003', [pre('OBS-9003', '모형·근사')]),
  c1({ layer: '효과', context: ctxQ({ 시료_매트릭스: '세포질', 관심량: 'GTP 고갈 시각' }) }), ...vetted('PTH-9001', 'CLM-9001', [pre('CLM-9003', '모형·근사')])],
{ cmd: 'status', id: 'CLM-9001', field: 'status' }, '보류');

OK('a6-formal-empty-premises', 'I09 형식 명제는 빈 전제 묶음으로 설 수 있다', [ev('claim.add', claim({ id: 'CLM-9001', type: 'formal', layer: null, context: undefined })), ev('path.add', pth('PTH-9001', 'CLM-9001', [], { link: { kind: 'deductive', warrant: '정의' } }))]);
OK('a7-path-retire-with-why', '이유 있는 경로 철회', [c1(), obsA(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('path.retire', { id: 'PTH-9001', why: '고정물 — 잘못 그린 경로' })]);
OK('a8-disc-design-control', '설계 단계 대조군(design: 참조)으로 판별 보류를 적는다', [c1(), c2({ layer: '기전' }), obsA(), ev('path.add', pth('PTH-9001', 'CLM-9002', [pre('CLM-9001', '관측·추정')])), ev('alt.add', alt('ALT-9001', 'PTH-9001', '예')), ev('disc.add', dsc('DSC-9001', 'ALT-9001', '보류', { controls: ['design:spike-recovery'] }))]);

// 거부 (규칙 50–57)
const base = () => [c1(), obsA()];
WP('150-path-target-missing', '없는 명제를 대상으로 경로를 그린다', 50, () => [obsA(), ev('path.add', pth('PTH-9001', 'CLM-9999', ['OBS-9001']))]);
WP('151-path-link-kind-unknown', '링크 종류가 어휘 밖이다', 50, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'], { link: { kind: 'magic', warrant: 'x' } }))]);
WP('152-path-role-unknown', '전제 역할이 9종 밖이다', 50, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', [pre('OBS-9001', '직관')]))]);
WP('153-path-duplicate-premise', 'I12 같은 전제를 한 경로에 두 번 적는다', 50, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001', 'OBS-9001']))]);
WP('154-path-empty-premises-empirical', 'I09 경험적 주장에 빈 전제 묶음', 51, () => [c1(), ev('path.add', pth('PTH-9001', 'CLM-9001', []))]);
WP('155-premise-counterfactual-role', 'I14 가상·반사실 역할을 정당화 전제 자리에', 52, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', [pre('OBS-9001', '가상·반사실')]))]);
WP('156-hypothetical-obs-for-empirical', 'I14 원문 부록 1: 가정 입력 계산값(OBS-0002)을 경험적 주장의 전제로', 52, () => [c1(), ev('path.add', pth('PTH-9001', 'CLM-9001', [pre('OBS-0002', '모형·근사')]))]);
WP('157-approximation-as-fact', 'I04 근사 명제를 관측·추정 역할(사실)로 쓴다', 52, () => [c1(), ev('claim.add', claim({ id: 'CLM-9003', type: 'approximation', layer: null, context: undefined })), ev('path.add', pth('PTH-9001', 'CLM-9001', [pre('CLM-9003', '관측·추정')]))]);
WP('158-hypothesis-premise-for-empirical', 'I14 가설 명제를 경험적 주장의 전제로', 52, () => [c1(), ev('path.add', pth('PTH-9001', 'CLM-9001', [pre('CLM-0002', '기전')]))]);
WP('159-simulated-obs-for-empirical', 'I14 실측 입력 계산값도 경험적 주장의 전제는 아니다', 52, () => [c1(), ev('obs.add', simulated({ id: 'OBS-9003' })), ev('path.add', pth('PTH-9001', 'CLM-9001', [pre('OBS-9003', '모형·근사')]))]);
WP('160-assess-without-criterion', '판정에 기준이 없다', 53, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('assess.add', asm('ASM-9001', sL('PTH-9001'), '적용 가능', { criterion: '' }))]);
WP('161-assess-without-why', '판정에 이유가 없다', 53, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('assess.add', asm('ASM-9001', sP('PTH-9001', 'OBS-9001'), '허용', { why: ' ' }))]);
WP('162-assess-value-out-of-vocab', '전제 판정값이 어휘 밖이다 (링크 어휘를 전제에)', 53, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('assess.add', asm('ASM-9001', sP('PTH-9001', 'OBS-9001'), '적용 가능'))]);
WP('163-assess-premise-not-in-path', '경로에 없는 전제를 판정한다', 53, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('assess.add', asm('ASM-9001', sP('PTH-9001', 'OBS-0001'), '허용'))]);
WP('164-assess-without-by', '판정자가 없다', 53, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('assess.add', asm('ASM-9001', sS('PTH-9001'), '성립', { by: null }))]);
WP('165-defeat-kind-unknown', '반박 종류가 어휘 밖이다', 54, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('defeat.add', { id: 'DEF-9001', kind: 'attack', target: 'CLM-9001', via: 'PTH-9001' })]);
WP('166-undercut-via-missing', 'via 경로 없이 링크를 공격한다', 54, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('defeat.add', { id: 'DEF-9001', kind: 'undercut', target: { path: 'PTH-9001' }, via: 'PTH-9999' })]);
WP('167-alt-shared-without-why', 'I19 공통 오류라는 판단에 이유가 없다', 55, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('alt.add', alt('ALT-9001', 'PTH-9001', '예', { shared: { value: '예', why: '' } }))]);
WP('168-alt-mimic-out-of-vocab', '흉내 판단값이 3값 밖이다', 55, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('alt.add', alt('ALT-9001', 'PTH-9001', '아마'))]);
WP('169-alt-path-missing', '없는 경로에 대안을 붙인다', 55, () => [...base(), ev('alt.add', alt('ALT-9001', 'PTH-9999', '예'))]);
WP('170-disc-discriminates-without-controls', 'I18 대조군 없이 가름이라 적는다', 56, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('alt.add', alt('ALT-9001', 'PTH-9001', '예')), ev('disc.add', dsc('DSC-9001', 'ALT-9001', '가름', { controls: [] }))]);
WP('171-disc-numbers-contradict', '수치(|Δ|≤z·σ)는 가를 수 없음인데 가름이라 적는다', 56, () => [...base(), obsB(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('alt.add', alt('ALT-9001', 'PTH-9001', '예')), ev('disc.add', dsc('DSC-9001', 'ALT-9001', '가름', { numbers: { delta: 0.1, sigma: 0.2 } }))]);
WP('172-disc-control-dangling', '대조군 참조가 없는 관측을 가리킨다', 56, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('alt.add', alt('ALT-9001', 'PTH-9001', '예')), ev('disc.add', dsc('DSC-9001', 'ALT-9001', '가름', { controls: ['OBS-9999'] }))]);
WP('173-override-without-by', 'I20 누가 넘겼는지 없다', 57, () => [c1(), ev('override.add', ovr('OVR-9001', 'CLM-9001', { by: '' }))]);
WP('174-override-without-why', 'I20 왜 넘겼는지 없다', 57, () => [c1(), ev('override.add', ovr('OVR-9001', 'CLM-9001', { why: undefined }))]);
WP('175-path-retire-without-why', '이유 없이 경로를 철회한다', 20, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('path.retire', { id: 'PTH-9001' })]);
WP('176-path-id-reused', '경로 번호를 다시 쓴다', 1, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001']))]);
WP('177-path-id-shape', '번호 사전에 없는 경로 번호 모양', 16, () => [...base(), ev('path.add', pth('PATH-1', 'CLM-9001', ['OBS-9001']))]);
P('178-path-counter-lowered', '경로 카운터를 되돌린다', 15, { kind: 'multi', steps: [app(...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001']))), { kind: 'lower_counter', key: 'PTH', to: 2 }] });
WP('179-path-link-without-warrant', '링크 보증(warrant)이 비었다', 50, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'], { link: { kind: 'causal', warrant: '' } }))]);
WP('180-assess-asof-not-date', '판정 날짜가 날짜가 아니다', 53, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('assess.add', asm('ASM-9001', sL('PTH-9001'), '적용 가능', { asof: '어제' }))]);
WP('181-cancel-for-missing-alt', '없는 대안의 상쇄 조건을 판정한다', 53, () => [...base(), ev('assess.add', asm('ASM-9001', { kind: 'cancel', alt: 'ALT-9999' }, '성립'))]);
WP('182-rebut-target-missing', 'rebut 대상 명제가 없다', 54, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('defeat.add', { id: 'DEF-9001', kind: 'rebut', target: 'CLM-9999', via: 'PTH-9001' })]);
WP('183-path-premise-self', '결론을 자기 전제로 쓴다', 50, () => [c1(), ev('path.add', pth('PTH-9001', 'CLM-9001', [pre('CLM-9001', '관측·추정')]))]);
WP('184-override-target-missing', '없는 명제를 넘긴다', 57, () => [ev('override.add', ovr('OVR-9001', 'CLM-9999'))]);

// WP3 검사 자리 보강 (mutate_checker --sites 가 찾은 빈 자리마다 하나)
WP('185-path-premises-not-array', 'premises 가 배열이 아니다', 50, () => [...base(), ev('path.add', { ...pth('PTH-9001', 'CLM-9001', []), premises: 'OBS-9001' })]);
WP('186-path-missing-joint-key', 'joint 키가 없다 — 없으면 null', 50, () => [...base(), ev('path.add', without(pth('PTH-9001', 'CLM-9001', ['OBS-9001']), 'joint'))]);
WP('187-path-premise-dangling', '없는 관측을 전제로 가리킨다', 50, () => [c1(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9999']))]);
WP('188-path-if-wrong-out-of-vocab', 'if_wrong 이 어휘 밖이다', 50, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', [pre('OBS-9001', '관측·추정', { if_wrong: '모름' })]))]);
WP('189-assess-subject-kind-unknown', '판정 대상 종류가 어휘 밖이다', 53, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('assess.add', asm('ASM-9001', { kind: 'claim', path: 'PTH-9001' }, '허용'))]);
WP('190-assess-path-missing', '없는 경로의 링크를 판정한다', 53, () => [...base(), ev('assess.add', asm('ASM-9001', sL('PTH-9999'), '적용 가능'))]);
WP('191-undercut-target-missing', 'undercut 대상 경로가 없다', 54, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('defeat.add', { id: 'DEF-9001', kind: 'undercut', target: { path: 'PTH-9999' }, via: 'PTH-9001' })]);
WP('192-undercut-self', '자기 링크를 자기 경로로 무효화한다', 54, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('defeat.add', { id: 'DEF-9001', kind: 'undercut', target: { path: 'PTH-9001' }, via: 'PTH-9001' })]);
WP('193-alt-text-empty', '대안 내용이 비었다', 55, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('alt.add', alt('ALT-9001', 'PTH-9001', '예', { text: '' }))]);
WP('194-alt-source-out-of-vocab', '대안 출처가 어휘 밖이다', 55, () => [...base(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('alt.add', alt('ALT-9001', 'PTH-9001', '예', { source: '자동 생성' }))]);
WP('195-disc-alt-missing', '없는 대안을 판별한다', 56, () => [...base(), obsB(), ev('disc.add', dsc('DSC-9001', 'ALT-9999', '보류'))]);
WP('196-disc-result-out-of-vocab', '판별 결과가 어휘 밖이다', 56, () => [...base(), obsB(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('alt.add', alt('ALT-9001', 'PTH-9001', '예')), ev('disc.add', dsc('DSC-9001', 'ALT-9001', '아마 가름'))]);
WP('197-disc-without-by', '판별자가 없다', 56, () => [...base(), obsB(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('alt.add', alt('ALT-9001', 'PTH-9001', '예')), ev('disc.add', dsc('DSC-9001', 'ALT-9001', '보류', { by: '' }))]);
WP('198-disc-numbers-malformed', '판별 수치의 sigma 가 0 이다', 56, () => [...base(), obsB(), ev('path.add', pth('PTH-9001', 'CLM-9001', ['OBS-9001'])), ev('alt.add', alt('ALT-9001', 'PTH-9001', '예')), ev('disc.add', dsc('DSC-9001', 'ALT-9001', '보류', { numbers: { delta: 1, sigma: 0 } }))]);

// ── WP4 영향·과거 시점 (사례 8개, plan/WP4_IMPACT.md) ─────────────────────
const twoPaths = () => [c1(), obsA(), obsB(), ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), ...vetted('PTH-9002', 'CLM-9001', ['OBS-9002'])];
const retractA = () => ev('obs.retract', { id: 'OBS-9001', why: '고정물 — 시료 오염' });
WX('impact-1a-I13-asof-before-retraction', 'I13 철회 전 시점의 상태가 당시 그대로 나온다', () => [c1(), obsA(), ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), retractA()],
  { cmd: 'asof', ids: ['last-1'], field: 'claims.CLM-9001.status' }, '범위 있는 지지');
WX('impact-1b-I13-asof-now', 'I13 철회 뒤 현재 상태', () => [c1(), obsA(), ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), retractA()],
  { cmd: 'asof', ids: ['last'], field: 'claims.CLM-9001.status' }, '지지 없음');
WX('impact-1c-I13-raw-kept', 'I13 철회해도 원자료는 남는다 (철회 표시만)', () => [c1(), obsA(), retractA()],
  { cmd: 'read', id: 'OBS-9001', field: 'retired' }, true);
WX('impact-2a-retract-independent-kept', '철회 → 독립 경로 유지: 상태 변화 없음, 막힌 경로 1, 남은 경로 1', () => [...twoPaths(), retractA()],
  { cmd: 'impact', ids: ['last'], field: 'summary' }, { kept: 1, no_alternative: 0, review: 0 });
WX('impact-2b-retract-surviving-path', '철회 → 남은 독립 경로가 이름으로 나온다', () => [...twoPaths(), retractA()],
  { cmd: 'impact', ids: ['last'], field: 'surviving' }, [{ claim: 'CLM-9001', paths: ['PTH-9002'] }]);
WX('impact-2c-no-over-propagation', '경로 하나만 막히고 상태가 그대로면 하위 주장으로 번지지 않는다', () => [...twoPaths(), c2({ layer: '효과' }), ...vetted('PTH-9003', 'CLM-9002', [pre('CLM-9001', '관측·추정')]), retractA()],
  { cmd: 'impact', ids: ['last'], field: 'downstream' }, []);
const lotShared = () => [c1(), ev('obs.add', measured({ id: 'OBS-9000', origin: { ...org('A'), lot: 'L1' } })),
  ev('obs.add', measured({ id: 'OBS-9001', derived_from: ['OBS-9000'], origin: org('A') })), ev('obs.add', measured({ id: 'OBS-9002', derived_from: ['OBS-9000'], origin: org('B') })),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), ...vetted('PTH-9002', 'CLM-9001', ['OBS-9002']),
  ev('obs.retract', { id: 'OBS-9000', why: '고정물 — 로트 L1 회수' })];
WX('impact-3a-shared-foundation-no-alternative', '원천 회수 → 두 경로 모두 막힘, 독립 대안 없음', lotShared, { cmd: 'impact', ids: ['last'], field: 'no_alternative' }, ['CLM-9001']);
WX('impact-3b-shared-foundation-named', '토대 공유로 함께 무너진 경로 쌍이 나온다', lotShared, { cmd: 'impact', ids: ['last'], field: 'shared_foundation.0.paths' }, ['PTH-9001', 'PTH-9002']);
WX('impact-4-downstream', 'Q 가 보류로 바뀌면 Q 를 전제로 쓴 R 이 표시된다', () => [c1(), c2({ layer: '효과' }), obsA(), ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']),
  ...vetted('PTH-9002', 'CLM-9002', [pre('CLM-9001', '관측·추정')]), ev('assess.add', asm('ASM-8001', sP('PTH-9001', 'OBS-9001'), '보류', { why: '고정물 — 검량 기록 재확인 필요' }))],
{ cmd: 'impact', ids: ['last'], field: 'downstream' }, ['CLM-9002']);
WX('impact-5-unrelated-event-empty', '무관한 사건은 영향 목록이 비어 있다 (과잉 철회 없음)', () => [...twoPaths(), ev('claim.add', claim({ id: 'CLM-9003', text: '무관한 명제.' }))],
  { cmd: 'impact', ids: ['last'], field: 'summary' }, { kept: 0, no_alternative: 0, review: 0 });
const ladder = (last) => [c1({ layer: '관찰' }), c2({ layer: '효과' }), ev('claim.add', claim({ id: 'CLM-9003', layer: '기전' })), obsA(),
  ...vetted('PTH-9001', 'CLM-9001', ['OBS-9001']), ...vetted('PTH-9002', 'CLM-9002', [pre('CLM-9001', '관측·추정')]), ...vetted('PTH-9003', 'CLM-9003', [pre('CLM-9002', '관측·추정')]), last];
WX('impact-6-ceiling-drops', '맨 위 경로가 막히면 상한이 한 층 내려간다', () => ladder(ev('assess.add', asm('ASM-8001', sL('PTH-9003'), '미해결', { why: '고정물 — 인과 설계 없음' }))),
  { cmd: 'impact', ids: ['last'], field: 'ceilings' }, [{ after: '효과', before: '기전', claim: 'CLM-9003' }]);
WX('impact-7-new-alternative', '흉내 가능한 대안이 대조군 없이 추가되면 상한이 내려가고 영향 보고서에 나온다', () => ladder(ev('alt.add', alt('ALT-9001', 'PTH-9003', '예', { text: '매트릭스 간섭' }))),
  { cmd: 'impact', ids: ['last'], field: 'pending.0.reasons.0.why' }, ['링크(causal): 대안 ALT-9001 미해결: 대안이 흉내 낼 수 있다 — 가를 판별 없음']);
WX('impact-8-override-propagates', '보류를 넘기면 넘김 표시가 하위 결론까지 영향 보고서에 나온다', () => pend20(),
  { cmd: 'impact', ids: ['last'], field: 'overrides' }, [{ by: ['OVR-9001'], claim: 'CLM-9001' }, { by: ['OVR-9001'], claim: 'CLM-9002' }]);

// 판정·영향 보고서 샘플의 사건 파일 (engine/samples/make_samples.mjs 가 쓴다)
const SAMPLES = [['enzyme', enzyme], ['lot-recall', lotShared]];
fs.mkdirSync(path.join(ROOT, 'engine/samples'), { recursive: true });
for (const [name, build] of SAMPLES) { asmN = 0; fs.writeFileSync(path.join(ROOT, 'engine/samples', `${name}.ops.json`), JSON.stringify({ at: '2026-12-20T02:00:00Z', ops: build() }, null, 1) + '\n'); }

const write = (dir, name, obj) => { fs.mkdirSync(path.join(HERE, dir), { recursive: true }); fs.writeFileSync(path.join(HERE, dir, name + '.json'), JSON.stringify(obj, null, 1) + '\n'); };
for (const d of ['rejections', 'accept', 'expect']) fs.rmSync(path.join(HERE, d), { recursive: true, force: true });
for (const r of R) write('rejections', r.file, { name: r.name, expect_rule: r.rule, ported_from: r.origin ?? null, mutate: r.mutate, ...(r.env ? { env: r.env } : {}) });
for (const a of A) write('accept', a.file, { name: a.name, mutate: app(...a.events) });
for (const x of X) write('expect', x.file, { name: x.name, mutate: app(...x.events), query: x.query, expect: x.expect });
console.log(`거부 ${R.length} (이식 ${R.filter((r) => r.origin).length}) · 수용 ${A.length} · 기대 ${X.length}`);

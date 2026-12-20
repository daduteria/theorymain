// 관측 객체 계약 — 실측·결정론 계산·확률론 계산·가상 시나리오를 구별하고,
// 모든 관측에 출처·조건·단위·버전·불확실성·적용 범위를 걸 수 있게 한다.
// 원장(engine/ledger.mjs)과 어댑터(engine/adapters/*)가 같은 계약을 쓴다. 외부 의존성 0.
//
// 키는 반드시 있어야 하고 값은 null 일 수 있다: null = "모른다/보고되지 않았다"(U), 키 없음 = 계약 위반.

// 근거 지위 순서: 앞이 강하다. 파생으로 지위가 올라가지 않는다 (ledger 규칙 45).
export const OBS_KINDS = ['measured', 'simulated', 'hypothetical'];

// 관측 종류별로 근거가 될 수 있는 명제 유형 (I14).
//  - measured: 무엇이든.
//  - simulated(입력이 실측인 계산): 경험적 주장의 근거가 될 수 없다. 근사·가설·형식 명제만.
//  - hypothetical(가상 입력): 가설·형식 명제만.
export const EVIDENCE_ROLE = {
  measured: ['empirical', 'hypothesis', 'approximation', 'decision', 'formal'],
  simulated: ['approximation', 'hypothesis', 'formal'],
  hypothetical: ['hypothesis', 'formal'],
};

export const REQUIRED_KEYS = ['quantity', 'value', 'unit', 'uncertainty', 'conditions', 'origin', 'version', 'scope', 'source'];
export const ORIGIN_KEYS = ['group', 'dataset', 'instrument', 'lot', 'sample', 'method_class'];
export const EXEC_MODES = ['deterministic', 'stochastic'];
// 입력값의 기원 (make-bio-database sceneOrigin 의 네 갈래와 같은 뜻, 이름은 우리 것).
export const INPUT_STATUS = ['measured', 'abstracted', 'assumed', 'unrecorded', 'mixed'];
export const UNCERTAINTY_KINDS = ['sd', 'se', 'interval', 'range', 'distribution', 'resolution', 'none_reported'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// 네 갈래 의미 (보고·화면용). 저장하지 않고 계산한다.
export function statusOf(o) {
  if (o.kind === 'measured') return '실측';
  if (o.kind === 'hypothetical') return o.execution ? `가상 시나리오(${o.execution.mode === 'stochastic' ? '확률론' : '결정론'} 계산)` : '가상 시나리오';
  if (o.kind === 'simulated') return o.execution?.mode === 'stochastic' ? '확률론 계산' : '결정론 계산';
  return '알 수 없음';
}

// 오류 목록 [{rule, msg}] 을 돌려준다. 빈 목록이면 통과.
export function validateObservation(o) {
  const errs = [];
  const E = (rule, msg) => errs.push({ rule, msg });

  // 규칙 41 — 종류 어휘와 종류별 필수 사항
  if (!OBS_KINDS.includes(o.kind)) { E(41, `알 수 없는 kind: ${o.kind} (measured|simulated|hypothetical)`); return errs; }

  // 규칙 42 — 연결 키 (출처·조건·단위·버전·불확실성·적용 범위)
  for (const k of REQUIRED_KEYS) if (!(k in o)) E(42, `${k} 키가 없다 — 모르면 null`);
  if ('origin' in o) {
    if (!isObj(o.origin)) E(42, 'origin 이 객체가 아니다');
    else for (const k of ORIGIN_KEYS) if (!(k in o.origin)) E(42, `origin.${k} 키가 없다 — 모르면 null`);
  }
  if ('conditions' in o && !isObj(o.conditions)) E(42, 'conditions 는 객체여야 한다 (조건이 없으면 {})');
  if ('unit' in o && o.unit !== null && typeof o.unit !== 'string') E(42, 'unit 은 문자열 또는 null');
  if ('version' in o && o.version !== null && typeof o.version !== 'string') E(42, 'version 은 문자열 또는 null');
  if ('scope' in o && o.scope !== null && !isObj(o.scope)) E(42, 'scope 는 객체 또는 null');
  if ('uncertainty' in o && o.uncertainty !== null) {
    if (!isObj(o.uncertainty) || !UNCERTAINTY_KINDS.includes(o.uncertainty.kind))
      E(42, `uncertainty.kind 가 어휘 밖이다: ${o.uncertainty?.kind} (${UNCERTAINTY_KINDS.join('|')})`);
  }
  if ('source' in o && o.source !== null) {
    if (!isObj(o.source) || !String(o.source.ext ?? '').trim()) E(42, 'source 는 {ext, locator} 객체여야 한다 (외부 자료 번호)');
  }
  if ('derived_from' in o && !Array.isArray(o.derived_from)) E(43, 'derived_from 은 배열이어야 한다');

  // 종류별 필수 사항
  if (o.kind === 'measured') {
    if (o.execution != null) E(41, '실측 관측에 execution 이 있다 — 계산 결과는 measured 가 아니다');
    if (o.source == null && !(Array.isArray(o.derived_from) && o.derived_from.length))
      E(41, '실측 관측에 source 가 없다 — 어디서 잰 값인지 가리켜야 한다');
  }
  if (o.kind === 'simulated' && !isObj(o.execution)) E(41, '계산 관측(simulated)에 execution 이 없다');

  if (isObj(o.execution)) {
    const x = o.execution;
    if (!EXEC_MODES.includes(x.mode)) E(41, `execution.mode 가 어휘 밖이다: ${x.mode} (deterministic|stochastic)`);
    for (const k of ['engine', 'engine_commit', 'input_sha256']) if (!String(x[k] ?? '').trim()) E(41, `execution.${k} 가 비었다`);
    if (!INPUT_STATUS.includes(x.inputs_status)) E(41, `execution.inputs_status 가 어휘 밖이다: ${x.inputs_status}`);

    // 규칙 45 — 입력이 실측이 아니면 결과는 가상이다 (계산이 근거를 승격하지 않는다, theory 42)
    if (o.kind === 'simulated' && x.inputs_status !== 'measured')
      E(45, `입력 기원이 ${x.inputs_status} 인데 simulated 로 적었다 — 실측 입력이 아니면 hypothetical`);

    // 규칙 46 — 결정론/확률론 실행 조건
    if (x.mode === 'deterministic') {
      if (x.seed != null) E(46, '결정론 실행에 seed 가 있다 — seed 는 확률론 실행에만');
    }
    if (x.mode === 'stochastic') {
      if (!Number.isInteger(x.seed)) E(46, `확률론 실행의 seed 가 정수가 아니다: ${x.seed} — 같은 seed 로 다시 낼 수 있어야 한다`);
      if (!Number.isInteger(x.replicates) || x.replicates < 1) E(46, `확률론 실행의 replicates 가 1 이상 정수가 아니다: ${x.replicates}`);
      if (o.uncertainty == null) E(46, '확률론 실행인데 uncertainty 가 null — 반복 간 퍼짐을 적는다');
    }
  }
  return errs;
}

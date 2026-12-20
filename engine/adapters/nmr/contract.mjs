// NMR 판정 기록 계약 — rules4.py(R-A..R-E)를 Node 로 다시 구현하고, 단계 A 감사에서 찾은 결함 5개를 막는 R-F..R-J 를 더한다.
// experiments/nmr_pilot4/rules4.py 는 고치지 않는다(실험 결과 보존). 두 구현의 일치는 engine/verify/nmr_parity.mjs 가 본다.
//
// 등록부는 원장에 동결한 스냅샷(EXT-0001, f3698a1)에서 읽는다. 기준 적용 범위는 곁의 criteria_scope.json.
//
// 결함과 규칙 (docs/reviews/MVP05_STAGE_A_AUDIT.md 의 반례 5개):
//   R-F  등록되지 않은 method_id 가 통과한다            → method_id 는 능력 표 methods 에 있어야 한다
//   R-G  method_id 와 nucleus/dimensionality 가 어긋나도 통과 → 등록된 방법 명세와 같아야 한다
//   R-H  결과 어휘 밖 값("아마도")이 통과한다             → candidate_role 별 결과 어휘
//   R-I  observation.assignment_used 가 없어도 통과(R-C 무력화) → 키가 있고 참/거짓이어야 한다
//   R-J  판정에 MATCH-M 하나만 인용해도 통과              → 인용 기준이 방법·역할·대안에 맞고, 판정이면 필요한 칸을 채워야 한다

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.AITIA_LEDGER_ROOT ? path.resolve(process.env.AITIA_LEDGER_ROOT) : path.resolve(HERE, '../../..');

export function loadRegistry(snapshotPath = path.join(ROOT, 'data/ledger/ext/EXT-0001.json')) {
  const snap = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
  const capDoc = snap.files['experiments/nmr_pilot4/method_capability.json'];
  const critDoc = snap.files['experiments/nmr_pilot4/criteria.json'];
  const scope = JSON.parse(fs.readFileSync(path.join(HERE, 'criteria_scope.json'), 'utf8'));
  return {
    commit: snap.source.commit,
    methods: capDoc.methods,
    cap: new Map(capDoc.capability.map((c) => [`${c.method}\u0000${c.alt}`, c])),
    crit: new Map(critDoc.criteria.map((c) => [`${c.id}\u0000${c.version}`, c])),
    scope,
  };
}

function capability(reg, methodId, altKind) {
  const c = reg.cap.get(`${methodId}\u0000${altKind}`);
  return c ? [c.value, c.condition ?? null] : ['미등록', null];
}
const truthy = (v) => !(v === undefined || v === null || v === false || v === 0 || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length));
const pyRepr = (o) => '{' + Object.entries(o).map(([k, v]) => `'${k}': ${typeof v === 'string' ? `'${v}'` : v}`).join(', ') + '}';

// rules4.py validate_judgment 와 같은 순서·같은 판단. 문구는 규칙 코드(R-x)로 대조한다.
export function validateLegacy(reg, rec) {
  const errs = [];
  const method = rec.method ?? {}, obs = rec.observation ?? {};
  const [value, cond] = capability(reg, rec.method_id, rec.alt_kind);
  for (const k of ['nucleus', 'dimensionality']) if (!(k in method)) errs.push(`R-B: method.${k} 없음`);
  if (rec.result === '가름' && value === '원리상 불가') errs.push(`R-A: ${rec.method_id}는 ${rec.alt_kind}을(를) 원리상 가를 수 없음`);
  if (truthy(obs.assignment_used) && rec.candidate_role === 'alternative') errs.push('R-C: 정답 구조를 전제한 배정 데이터를 대안 판별에 씀');
  if (rec.result === '가를 수 없음(방법상 불가)') {
    if (value !== '원리상 불가') errs.push('R-D: 능력 표에 원리상 불가로 등록되지 않은 칸');
    else if (truthy(cond) && (rec.condition ?? {}).status !== '확인(기록 기준)') errs.push(`R-D: 조건 ${pyRepr(cond)}이 확인되지 않았는데 방법상 불가로 판정`);
  }
  const cites = rec.criteria;
  if (!truthy(cites)) errs.push('R-E: 인용한 기준 없음');
  for (const c of truthy(cites) ? cites : []) {
    const r = reg.crit.get(`${c.id}\u0000${c.version}`);
    if (!r) errs.push(`R-E: 등록부에 없는 기준 ${JSON.stringify(c)}`);
    else if (r.state === 'RETIRED' && rec.purpose === 'judgment') errs.push(`R-E: 폐기된 기준 ${c.id} v${c.version}을 판정에 씀`);
  }
  return errs;
}

// 새 규칙 R-F..R-J
export function validateNew(reg, rec) {
  const errs = [];
  const method = rec.method ?? {}, obs = rec.observation ?? {};
  const spec = reg.methods[rec.method_id];
  // R-F
  if (!spec) errs.push(`R-F: 등록되지 않은 방법 ${JSON.stringify(rec.method_id)}`);
  // R-G
  if (spec) {
    const allowedNuc = spec.nucleus === '-' ? null : String(spec.nucleus).split(' or ').map((s) => s.trim());
    if (allowedNuc && 'nucleus' in method && !allowedNuc.includes(String(method.nucleus)))
      errs.push(`R-G: ${rec.method_id} 의 핵은 ${spec.nucleus} 인데 기록은 ${method.nucleus}`);
    if (spec.dimensionality !== '-' && 'dimensionality' in method && method.dimensionality !== spec.dimensionality)
      errs.push(`R-G: ${rec.method_id} 의 차원은 ${spec.dimensionality} 인데 기록은 ${method.dimensionality}`);
  }
  // R-H
  const vocab = reg.scope.result_vocab[rec.candidate_role];
  if (!vocab) errs.push(`R-H: candidate_role 이 어휘 밖 ${JSON.stringify(rec.candidate_role)} (true|alternative)`);
  else if (!vocab.includes(rec.result)) errs.push(`R-H: ${rec.candidate_role} 기록의 결과 ${JSON.stringify(rec.result)} 가 어휘 밖 (${vocab.join('|')})`);
  if (rec.candidate_role === 'true' && rec.alt_kind != null) errs.push('R-H: 참 후보 기록에 alt_kind 가 있다');
  if (rec.candidate_role === 'alternative' && rec.alt_kind == null) errs.push('R-H: 대안 기록에 alt_kind 가 없다');
  // R-I
  if (!('assignment_used' in obs)) errs.push('R-I: observation.assignment_used 가 없다 — 배정 데이터 사용 여부를 적어야 R-C 가 작동한다');
  else if (typeof obs.assignment_used !== 'boolean') errs.push(`R-I: observation.assignment_used 가 참/거짓이 아니다: ${JSON.stringify(obs.assignment_used)}`);
  // R-J
  const cites = Array.isArray(rec.criteria) ? rec.criteria : [];
  const slots = new Set();
  for (const c of cites) {
    const s = reg.scope.criteria[c.id];
    if (!s) { errs.push(`R-J: 적용 범위가 등록되지 않은 기준 ${c.id}`); continue; }
    if (!s.methods.includes(rec.method_id)) errs.push(`R-J: 기준 ${c.id} 는 방법 ${rec.method_id} 에 쓸 수 없다`);
    if (!s.roles.includes(rec.candidate_role)) errs.push(`R-J: 기준 ${c.id} 는 ${rec.candidate_role} 기록에 쓸 수 없다`);
    if (rec.alt_kind != null) {
      if (s.alt_kinds && !s.alt_kinds.includes(rec.alt_kind)) errs.push(`R-J: 기준 ${c.id} 는 대안 ${rec.alt_kind} 에 쓸 수 없다`);
      if (s.alt_kinds_excluded && s.alt_kinds_excluded.includes(rec.alt_kind)) errs.push(`R-J: 기준 ${c.id} 는 대안 ${rec.alt_kind} 에 쓸 수 없다`);
    }
    slots.add(s.slot);
  }
  if (rec.purpose === 'judgment') {
    const [value] = capability(reg, rec.method_id, rec.alt_kind);
    const need = reg.scope.required_for_judgment[value === '원리상 불가' ? 'method_impossible' : 'computed'];
    const missing = need.filter((s) => !slots.has(s));
    if (missing.length) errs.push(`R-J: 판정에 필요한 기준 칸이 비었다: ${missing.join(', ')}`);
  }
  return errs;
}

export const validateRecord = (reg, rec) => [...validateLegacy(reg, rec), ...validateNew(reg, rec)];
export const codes = (errs) => [...new Set(errs.map((e) => e.split(':')[0]))].sort();

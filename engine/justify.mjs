// 정당화 + 대안 판별 → 층별 상한 (WP3, K0 본체). 원장(ledger.mjs)이 재생한 상태 위에서 계산만 한다. 외부 의존성 0.
//
// 사건: path.add / path.retire / assess.add / defeat.add / alt.add / disc.add / override.add
// 계산: support(Q) 판단 축 4개 · ceiling(Q) 층별 상한과 막은 대안 · reviewQueue(Q) 검토 순서 · independent(A, B)
//
// 규범 (CORE_ENGINE 5절, theory 42·48·49, 원문 5-2·5-3·6-3)
//  - 3값: 예 / 아니오 / 보류. 경로 안은 AND, 경로 사이는 OR. 모르는 것은 보류로 전파한다. 보류 ≠ 부적격.
//  - 적격성은 사람이 assess 로 적는다. 엔진은 조합만 한다. 판정이 없으면 보류.
//  - 결과(사전등록 판정)의 방향은 전제 자격을 바꾸지 않는다 (I01). 이 모듈은 prereg 를 읽지 않는다.
//  - 대안 하나는 그 링크의 undercut 후보다. mimic=예이면 가름 판별이 있을 때만 풀린다 (I17·I18).
//  - 공통 오류 넘김(shared=예)은 상쇄 조건 판정이 '성립'일 때만 (I19, theory 40 §6).

export const ROLES = ['정의·수학', '실험 배경 사실', '관측·추정', '기전', '모형·근사', '통계적 가정', '인과 식별', '가상·반사실', '결정 기준'];
export const LINK_KINDS = ['deductive', 'statistical', 'causal', 'measurement', 'analogical', 'abductive'];
export const LAYERS = ['판독값', '관찰', '효과', '기전'];
const ASSESS_VALUES = {
  premise: { 허용: '예', 조건부: '예', 보류: '보류', 부적격: '아니오', '해당 없음': '아니오' },
  link: { '적용 가능': '예', 미해결: '보류', '잘못된 연결': '아니오' },
  joint: { 성립: '예', 보류: '보류', 미성립: '아니오' },
  sufficiency: { 성립: '예', 보류: '보류', 미성립: '아니오' },
  cancel: { 성립: '예', 보류: '보류', 미성립: '아니오' },
};
const TRI = ['예', '아니오', '보류'];
const DISC_RESULTS = ['가름', '가를 수 없음', '보류'];
const ALT_SOURCES = ['사람', '목록 카드', 'X03'];
const IF_WRONG = ['흉내', '망가짐'];
const TRANSFER_KEYS = ['대상', '종', '시료_매트릭스', '관심량'];   // 다르면 이전 판정이 있어야 한다 (I07)
// 관측 종류별로 근거가 될 수 있는 명제 유형 — contracts/obs.mjs EVIDENCE_ROLE 과 같다 (I14)
const OBS_ROLE = {
  measured: ['empirical', 'hypothesis', 'approximation', 'decision', 'formal'],
  simulated: ['approximation', 'hypothesis', 'formal'],
  hypothetical: ['hypothesis', 'formal'],
};

const str = (v) => String(v ?? '').trim();
const AND = (vs) => (vs.includes('아니오') ? '아니오' : vs.includes('보류') ? '보류' : '예');
const OR = (vs) => (vs.includes('예') ? '예' : vs.includes('보류') ? '보류' : '아니오');
const RANK = { 아니오: 0, 보류: 1, 예: 2 };

export const JUSTIFY_KINDS = ['path.add', 'path.retire', 'assess.add', 'defeat.add', 'alt.add', 'disc.add', 'override.add'];
export const JUSTIFY_NS = [['PTH', 'paths'], ['ASM', 'assess'], ['DEF', 'defeats'], ['ALT', 'alts'], ['DSC', 'discs'], ['OVR', 'overrides']];
export const emptyJustify = () => ({ paths: new Map(), assess: new Map(), defeats: new Map(), alts: new Map(), discs: new Map(), overrides: new Map() });

// 재생: ledger.replay 가 부른다.
export function replayJustify(J, e, p, at, rep, retireOf) {
  const put = (m, what) => {
    if (m.has(p.id)) { rep?.err(at, 1, `${what} 번호 재사용: ${p.id}`); return; }
    m.set(p.id, { ...e.payload, seq: e.seq, at: e.at, retired: false });
  };
  switch (e.kind) {
    case 'path.add': return put(J.paths, '경로');
    case 'path.retire': return retireOf(J.paths, p, at, e, '경로');
    case 'assess.add': return put(J.assess, '판정');
    case 'defeat.add': return put(J.defeats, '반박');
    case 'alt.add': return put(J.alts, '대안');
    case 'disc.add': return put(J.discs, '판별');
    case 'override.add': return put(J.overrides, '넘김');
  }
}

// 판별 수치: 예측 차이 |Δ| 가 z·σ 보다 크면 가름 (make-bio-database obs_compare 와 같은 착상, 코드는 복사하지 않음)
export const discFromNumbers = (n) => (Math.abs(n.delta) > (n.z ?? 1.96) * n.sigma ? '가름' : '가를 수 없음');
// derived_from 을 따라 올라가 철회된 원천이 있으면 그 번호 (원천을 철회하면 파생도 함께 재심사, I06)
function retiredRoot(obs, id, seen = new Set()) {
  if (seen.has(id)) return null; seen.add(id);
  for (const d of obs.get(id)?.derived_from || []) { const o = obs.get(d); if (!o) continue; if (o.retired) return d; const r = retiredRoot(obs, d, seen); if (r) return r; }
  return null;
}
const subjectKey = (s) => (s?.kind === 'premise' ? `premise|${s.path}|${s.ref}` : s?.kind === 'cancel' ? `cancel|${s.alt}` : `${s?.kind}|${s?.path}`);

// ── 검사 (규칙 50–57) ─────────────────────────────────────────────
export function validateJustify(state, rep, idOk) {
  const { claims, obs, paths, assess, defeats, alts, discs, overrides } = state;
  const refExists = (r) => claims.has(r) || obs.has(r);
  for (const [id, x] of [...paths, ...assess, ...defeats, ...alts, ...discs, ...overrides]) if (!idOk(id)) rep.err(`justify/${id}`, 16, '번호 사전에 없는 번호 모양');

  for (const [id, p] of paths) {
    const at = `path/${id}`;
    const tgt = claims.get(p.target);
    if (!tgt) rep.err(at, 50, `target 이 없는 명제다: ${p.target}`);
    if (!Array.isArray(p.premises)) { rep.err(at, 50, 'premises 가 배열이 아니다'); continue; }
    if (!p.link || !LINK_KINDS.includes(p.link.kind)) rep.err(at, 50, `link.kind 가 어휘 밖이다: ${p.link?.kind} (${LINK_KINDS.join('|')})`);
    if (!str(p.link?.warrant)) rep.err(at, 50, 'link.warrant 가 비었다 — 왜 전제에서 결론이 나오는지 적는다');
    for (const k of ['joint', 'sufficiency', 'context']) if (!(k in p)) rep.err(at, 50, `${k} 키가 없다 — 없으면 null`);
    // I09: 빈 전제 묶음은 경험적 주장을 지지하지 못한다. formal 만 허용.
    if (!p.premises.length && tgt && tgt.type !== 'formal') rep.err(at, 51, `${tgt.type} 주장에 빈 전제 묶음 — 형식 명제만 전제 없이 설 수 있다 (I09)`);
    const seen = new Set();
    for (const pr of p.premises) {
      const pat = `${at} 전제 ${pr?.ref}`;
      if (!refExists(pr?.ref)) { rep.err(pat, 50, '없는 명제·관측을 전제로 가리킨다'); continue; }
      if (pr.ref === p.target) rep.err(pat, 50, '결론을 자기 전제로 쓴다');
      if (seen.has(pr.ref)) rep.err(pat, 50, '같은 전제를 두 번 적었다 (I12 이중 계산)');
      seen.add(pr.ref);
      if (!ROLES.includes(pr.role)) { rep.err(pat, 50, `역할이 어휘 밖이다: ${pr.role}`); continue; }
      if (pr.if_wrong != null && !IF_WRONG.includes(pr.if_wrong)) rep.err(pat, 50, `if_wrong 이 어휘 밖이다: ${pr.if_wrong} (흉내|망가짐)`);
      // I14: 가상·반사실은 어떤 경우에도 정당화 전제가 아니다.
      if (pr.role === '가상·반사실') rep.err(pat, 52, '가상·반사실 역할은 정당화 전제 자리에 올 수 없다 (I14)');
      const o = obs.get(pr.ref);
      if (o && tgt && !(OBS_ROLE[o.kind] || []).includes(tgt.type))
        rep.err(pat, 52, `${o.kind} 관측은 ${tgt.type} 주장의 전제가 될 수 없다 (I14)`);
      const c = claims.get(pr.ref);
      if (c && c.type === 'approximation' && pr.role !== '모형·근사')
        rep.err(pat, 52, `근사 명제를 '${pr.role}' 역할로 쓴다 — 근사는 모형·근사 역할로만, 사실로 승격하지 않는다 (I04)`);
      if (c && c.type === 'hypothesis' && tgt?.type === 'empirical')
        rep.err(pat, 52, '가설 명제를 경험적 주장의 전제로 쓴다 — 가설은 확인된 전제가 아니다 (I14)');
    }
  }
  for (const [id, a] of assess) {
    const at = `assess/${id}`;
    const s = a.subject || {};
    const vocab = ASSESS_VALUES[s.kind];
    if (!vocab) { rep.err(at, 53, `subject.kind 가 어휘 밖이다: ${s.kind}`); continue; }
    if (s.kind === 'cancel') { if (!alts.has(s.alt)) rep.err(at, 53, `없는 대안의 상쇄 조건을 판정한다: ${s.alt}`); }
    else {
      const p = paths.get(s.path);
      if (!p) rep.err(at, 53, `없는 경로를 판정한다: ${s.path}`);
      else if (s.kind === 'premise' && !(p.premises || []).some((x) => x.ref === s.ref)) rep.err(at, 53, `경로 ${s.path} 에 없는 전제를 판정한다: ${s.ref}`);
    }
    if (!(a.value in vocab)) rep.err(at, 53, `${s.kind} 판정값이 어휘 밖이다: ${a.value} (${Object.keys(vocab).join('|')})`);
    for (const k of ['criterion', 'by', 'why']) if (!str(a[k])) rep.err(at, 53, `${k} 가 비었다 — 판정은 기준·판정자·이유가 있어야 한다`);
    if (!/^\d{4}-\d{2}-\d{2}/.test(str(a.asof))) rep.err(at, 53, `asof 가 날짜가 아니다: ${a.asof}`);
  }
  for (const [id, d] of defeats) {
    const at = `defeat/${id}`;
    if (!['rebut', 'undercut'].includes(d.kind)) rep.err(at, 54, `kind 가 어휘 밖이다: ${d.kind} (rebut|undercut)`);
    if (!paths.has(d.via)) rep.err(at, 54, `via 경로가 없다: ${d.via}`);
    if (d.kind === 'rebut' && !claims.has(d.target)) rep.err(at, 54, `rebut 대상 명제가 없다: ${d.target}`);
    if (d.kind === 'undercut' && !paths.has(d.target?.path)) rep.err(at, 54, `undercut 대상 경로가 없다: ${d.target?.path}`);
    if (d.kind === 'undercut' && d.target?.path === d.via) rep.err(at, 54, '자기 링크를 자기 경로로 무효화한다');
  }
  for (const [id, x] of alts) {
    const at = `alt/${id}`;
    if (!paths.has(x.target?.path)) rep.err(at, 55, `대안이 붙을 경로가 없다: ${x.target?.path}`);
    if (!str(x.text)) rep.err(at, 55, 'text 가 비었다');
    for (const k of ['mimic', 'shared']) {
      if (!TRI.includes(x[k]?.value)) rep.err(at, 55, `${k}.value 가 어휘 밖이다: ${x[k]?.value} (예|아니오|보류)`);
      if (!str(x[k]?.why)) rep.err(at, 55, `${k}.why 가 비었다 — ${k === 'shared' ? '공통 오류라는 판단에도 이유가 있어야 한다 (I19)' : '흉내 여부의 이유'}`);
    }
    if (!ALT_SOURCES.includes(x.source)) rep.err(at, 55, `source 가 어휘 밖이다: ${x.source} (${ALT_SOURCES.join('|')})`);
  }
  for (const [id, d] of discs) {
    const at = `disc/${id}`;
    if (!alts.has(d.alt)) rep.err(at, 56, `없는 대안을 판별한다: ${d.alt}`);
    if (!Array.isArray(d.controls) || !d.controls.length)
      rep.err(at, 56, `controls 가 비었다 — 대안을 떠올린 것은 배제가 아니다, 가를 대조군이 있어야 한다 (I18)`);
    for (const c of d.controls || []) if (!(refExists(c) || /^design:\S+/.test(str(c)))) rep.err(at, 56, `대조군 참조가 없는 관측·명제이고 design: 참조도 아니다: ${c}`);
    if (!DISC_RESULTS.includes(d.result)) rep.err(at, 56, `result 가 어휘 밖이다: ${d.result}`);
    for (const k of ['criterion', 'by', 'why']) if (!str(d[k])) rep.err(at, 56, `${k} 가 비었다`);
    if (d.numbers != null) {
      const n = d.numbers;
      if (typeof n.delta !== 'number' || typeof n.sigma !== 'number' || !(n.sigma > 0)) rep.err(at, 56, 'numbers 는 {delta, sigma>0, z?} 숫자여야 한다');
      else if (d.result !== '보류' && discFromNumbers(n) !== d.result)
        rep.err(at, 56, `사람 판정 '${d.result}' 이 수치 계산 '${discFromNumbers(n)}' 과 다르다 (|Δ|=${Math.abs(n.delta)}, z·σ=${(n.z ?? 1.96) * n.sigma})`);
    }
  }
  for (const [id, o] of overrides) {
    const at = `override/${id}`;
    if (!claims.has(o.target)) rep.err(at, 57, `넘길 명제가 없다: ${o.target}`);
    for (const k of ['by', 'why', 'asof']) if (!str(o[k])) rep.err(at, 57, `${k} 가 비었다 — 보류 넘기기는 누가·언제·왜가 있어야 한다 (I20)`);
  }
}

// ── 계산 ──────────────────────────────────────────────────────────
function latestBy(map, keyOf) {
  const out = new Map();
  for (const x of [...map.values()].sort((a, b) => a.seq - b.seq)) out.set(keyOf(x), x);
  return out;
}

// 전체 평가: 최소 고정점 (모든 명제 '아니오'에서 시작해 단조 증가). 순환만으로는 근거가 생기지 않는다 (I10).
export function evaluate(state) {
  const { claims, obs, paths, alts } = state;
  const A = latestBy(state.assess, (a) => subjectKey(a.subject));
  const D = latestBy(state.discs, (d) => d.alt);
  const ovrBy = new Map();
  for (const o of state.overrides.values()) { if (!ovrBy.has(o.target)) ovrBy.set(o.target, []); ovrBy.get(o.target).push(o.id); }
  // 형식이 깨진 경로(규칙 50 오류)는 계산에서 뺀다 — 검사 보고가 계산 예외에 묻히지 않게
  const livePaths = [...paths.values()].filter((p) => !p.retired && claims.has(p.target) && Array.isArray(p.premises) && p.link);
  const altsOn = new Map();
  for (const a of alts.values()) { const k = a.target?.path; if (!altsOn.has(k)) altsOn.set(k, []); altsOn.get(k).push(a); }
  const undercuts = [...state.defeats.values()].filter((d) => d.kind === 'undercut');
  const rebuts = [...state.defeats.values()].filter((d) => d.kind === 'rebut');

  let val = new Map([...claims.keys()].map((k) => [k, '아니오']));
  let overridden = new Map();   // 명제 → 넘김 기록(자기 또는 물려받은)
  let detail = new Map();

  const evalAlt = (a) => {
    const disc = D.get(a.id);
    if (disc?.result === '가름') return { value: '예', why: `판별 ${disc.id} 가름 (대조군 ${disc.controls.join(', ')})` };
    if (a.shared?.value === '예') {
      const c = A.get(`cancel|${a.id}`);
      const cv = c ? ASSESS_VALUES.cancel[c.value] : null;
      if (cv === '예') return { value: '예', why: `공통 오류 넘김 — 상쇄 조건 판정 ${c.id} 성립` };
      if (cv !== '아니오') return { value: '보류', why: `공통 오류 넘김인데 상쇄 조건 판정 ${c ? `${c.id} 보류` : '없음'} (I19)` };
    }
    if (a.mimic?.value === '아니오' && a.shared?.value !== '예') return { value: '예', why: '흉내 내지 못함' };
    const dw = disc ? `판별 ${disc.id} 결과 '${disc.result}'` : '가를 판별 없음';
    return { value: '보류', why: `대안이 흉내 낼 수 ${a.mimic?.value === '예' ? '있다' : '있는지 모른다'} — ${dw}` };
  };

  const evalPath = (p, cur) => {
    const tgt = claims.get(p.target);
    const prem = p.premises.map((pr) => {
      const why = [], flags = [];
      const a = A.get(`premise|${p.id}|${pr.ref}`);
      let av = a ? ASSESS_VALUES.premise[a.value] : '보류';
      if (!a) why.push('적격성 판정 없음');
      else { if (av !== '예') why.push(`판정 ${a.id} ${a.value}`); if (a.value === '조건부') flags.push(`조건부: ${a.why}`); }
      let rv = '예';
      const c = claims.get(pr.ref), o = obs.get(pr.ref);
      if (c) {
        if (c.retired) { rv = '아니오'; why.push('전제 명제 철회됨'); }
        else {
          rv = cur.get(pr.ref);
          if (rv === '보류') why.push('전제 명제가 보류 — 물려받음');
          if (rv === '아니오') why.push('전제 명제가 지지되지 않음');
          if (overridden.has(pr.ref)) flags.push(`넘김 물려받음: ${overridden.get(pr.ref).join(', ')}`);
        }
        // I07 맥락 이전
        const diff = TRANSFER_KEYS.filter((k) => c.context?.[k] != null && tgt?.context?.[k] != null && c.context[k] !== tgt.context[k]);
        if (diff.length && !str(a?.transfer_why)) { av = av === '아니오' ? av : '보류'; why.push(`맥락 이전 판정 없음 (${diff.map((k) => `${k}: ${c.context[k]} → ${tgt.context[k]}`).join(', ')})`); }
      }
      if (o?.retired) { rv = '아니오'; why.push('전제 관측 철회됨'); }
      else if (o) { const gone = retiredRoot(obs, pr.ref); if (gone) { rv = '아니오'; why.push(`전제 관측의 원천 ${gone} 철회됨 (I06 토대 공유 재심사)`); } }
      const evidence = o ? `${o.kind}${o.retired ? ' (철회)' : ''}` : c ? (c.retired ? '철회' : `명제 ${rv}`) : null;
      return { ref: pr.ref, role: pr.role, value: AND([av, rv]), eligibility: a ? a.value : '판정 없음', evidence, why, flags };
    });
    const la = A.get(`link|${p.id}`);
    const linkWhy = [];
    let lv = la ? ASSESS_VALUES.link[la.value] : '보류';
    if (!la) linkWhy.push('링크 판정 없음');
    else if (lv !== '예') linkWhy.push(`판정 ${la.id} ${la.value}: ${la.why}`);
    const altRes = (altsOn.get(p.id) || []).map((a) => ({ id: a.id, text: a.text, mimic: a.mimic?.value, ...evalAlt(a) }));
    for (const r of altRes) if (r.value !== '예') linkWhy.push(`대안 ${r.id} 미해결: ${r.why}`);
    const ucs = undercuts.filter((d) => d.target?.path === p.id).map((d) => {
      const vp = paths.get(d.via);
      const v = vp && !vp.retired ? pathVal.get(d.via) ?? '아니오' : '아니오';
      return { id: d.id, via: d.via, value: v };
    });
    for (const u of ucs) if (u.value !== '아니오') linkWhy.push(`undercut ${u.id} (경로 ${u.via} ${u.value}) 미해결`);
    const link = AND([lv, ...altRes.map((r) => r.value), ...ucs.map((u) => (u.value === '아니오' ? '예' : '보류'))]);
    const one = (kind) => {
      if (kind === 'joint' && p.premises.length <= 1) return { value: '예', why: ['전제 하나 — 공동 조건 해당 없음'] };
      const x = A.get(`${kind}|${p.id}`);
      if (!x) return { value: '보류', why: [`${kind === 'joint' ? '공동 조건' : '충분성'} 판정 없음`] };
      const v = ASSESS_VALUES[kind][x.value];
      return { value: v, why: v === '예' ? [] : [`판정 ${x.id} ${x.value}: ${x.why}`] };
    };
    const joint = one('joint'), suff = one('sufficiency');
    const value = AND([...prem.map((x) => x.value), link, joint.value, suff.value]);
    return { id: p.id, target: p.target, value, premises: prem, link: { value: link, why: linkWhy, alts: altRes, undercuts: ucs }, joint, sufficiency: suff,
      flags: prem.flatMap((x) => x.flags) };
  };

  let pathVal = new Map();
  for (let iter = 0; iter < claims.size + livePaths.length + 5; iter++) {
    const nextPath = new Map(), nextVal = new Map(), nextOvr = new Map(), nextDetail = new Map();
    for (const p of livePaths) { const r = evalPath(p, val); nextPath.set(p.id, r.value); nextDetail.set(p.id, r); }
    for (const [cid, c] of claims) {
      const ps = livePaths.filter((p) => p.target === cid);
      let v = c.retired ? '아니오' : OR(ps.map((p) => nextPath.get(p.id)));
      const inherited = ps.filter((p) => nextPath.get(p.id) === '예').flatMap((p) => nextDetail.get(p.id).flags.filter((f) => f.startsWith('넘김')));
      if (v === '보류' && ovrBy.has(cid)) { v = '예'; nextOvr.set(cid, [...ovrBy.get(cid)]); }
      else if (v === '예' && inherited.length && !ps.some((p) => nextPath.get(p.id) === '예' && !nextDetail.get(p.id).flags.some((f) => f.startsWith('넘김'))))
        nextOvr.set(cid, [...new Set(inherited.flatMap((f) => f.replace(/^넘김 물려받음: /, '').split(', ')))]);
      nextVal.set(cid, v);
    }
    const same = [...nextVal].every(([k, v]) => val.get(k) === v) && [...nextPath].every(([k, v]) => pathVal.get(k) === v) && nextOvr.size === overridden.size;
    val = nextVal; pathVal = nextPath; overridden = nextOvr; detail = nextDetail;
    if (same && iter > 0) break;
  }

  // Q 현재 지지 (판단 축 4). rebut 은 반대 경로가 심사돼 '예'일 때만 반영한다 (I15).
  const status = new Map();
  for (const [cid, c] of claims) {
    const base = val.get(cid);
    const rb = rebuts.filter((d) => d.target === cid).map((d) => ({ id: d.id, via: d.via, value: pathVal.get(d.via) ?? '아니오' }));
    const live = rb.filter((r) => r.value === '예');
    let s;
    if (c.retired) s = '철회';
    else if (base === '예') s = live.length ? '상충' : '범위 있는 지지';
    else if (live.length) s = '반박';
    else if (base === '보류') s = '보류';
    else s = '지지 없음';
    status.set(cid, { value: s, base, overridden: overridden.get(cid) || null, rebuts: rb });
  }
  return { val, pathVal, detail, status, livePaths };
}

const reasonsOf = (ev, cid) => ev.livePaths.filter((p) => p.target === cid).map((p) => {
  const d = ev.detail.get(p.id);
  const why = [
    ...d.premises.filter((x) => x.value !== '예').map((x) => `전제 ${x.ref}(${x.role}): ${x.why.join('; ')}`),
    ...(d.link.value !== '예' ? [`링크(${p.link.kind}): ${d.link.why.join('; ')}`] : []),
    ...(d.joint.value !== '예' ? [`공동 조건: ${d.joint.why.join('; ')}`] : []),
    ...(d.sufficiency.value !== '예' ? [`충분성: ${d.sufficiency.why.join('; ')}`] : []),
  ];
  return { path: p.id, value: d.value, why, conditions: d.flags.filter((f) => f.startsWith('조건부')) };
});

export function support(state, cid, ev = evaluate(state)) {
  const st = ev.status.get(cid);
  if (!st) return null;
  const paths = ev.livePaths.filter((p) => p.target === cid).map((p) => {
    const d = ev.detail.get(p.id);
    return { path: p.id, value: d.value,
      // 축 1 전제 증거(관측 종류·철회, 명제 전제의 현재 값) · 축 2 역할 적격성(경로마다 사람 판정)
      premises: d.premises.map((x) => ({ ref: x.ref, role: x.role, evidence: x.evidence, eligibility: x.eligibility, value: x.value, why: x.why })),
      link: { value: { 예: '적용 가능', 보류: '미해결', 아니오: '잘못된 연결' }[d.link.value], why: d.link.why },   // 축 3
      joint: d.joint.value, sufficiency: d.sufficiency.value };
  });
  return { claim: cid, status: st.value, overridden: st.overridden, rebuts: st.rebuts, paths, reasons: reasonsOf(ev, cid) };
}

// 사슬: Q 와 전제 닫힘 안의 명제들 (층이 있는 것)
function chainOf(state, ev, cid) {
  const seen = new Set(), out = [];
  const walk = (c) => {
    if (seen.has(c)) return; seen.add(c);
    out.push(c);
    for (const p of ev.livePaths.filter((x) => x.target === c)) for (const pr of p.premises) if (state.claims.has(pr.ref)) walk(pr.ref);
  };
  walk(cid);
  return out;
}

export function ceiling(state, cid, ev = evaluate(state)) {
  const chain = chainOf(state, ev, cid).filter((c) => LAYERS.includes(state.claims.get(c)?.layer));
  const ok = chain.filter((c) => ev.status.get(c).value === '범위 있는 지지');
  const top = ok.reduce((m, c) => Math.max(m, LAYERS.indexOf(state.claims.get(c).layer)), -1);
  const above = chain.filter((c) => LAYERS.indexOf(state.claims.get(c).layer) > top && ev.status.get(c).value !== '범위 있는 지지')
    .sort((a, b) => LAYERS.indexOf(state.claims.get(a).layer) - LAYERS.indexOf(state.claims.get(b).layer))
    .map((c) => {
      const blocking = ev.livePaths.filter((p) => p.target === c).flatMap((p) => ev.detail.get(p.id).link.alts.filter((a) => a.value !== '예').map((a) => ({ alt: a.id, path: p.id, text: a.text, why: a.why })));
      return { claim: c, layer: state.claims.get(c).layer, status: ev.status.get(c).value, blocking_alternatives: blocking, reasons: reasonsOf(ev, c) };
    });
  const overridden = ok.filter((c) => ev.status.get(c).overridden).map((c) => ({ claim: c, by: ev.status.get(c).overridden }));
  return { claim: cid, ceiling: top >= 0 ? LAYERS[top] : null, supported: ok, overridden, above };
}

// 검토 순서 (원문 5-3): 틀렸을 때 관찰을 흉내 낼 수 있는 것을 앞에. 순서만 바꾸고 판정에는 영향 없음.
export function reviewQueue(state, cid, ev = evaluate(state)) {
  const items = [];
  for (const c of chainOf(state, ev, cid)) for (const p of ev.livePaths.filter((x) => x.target === c)) {
    const d = ev.detail.get(p.id);
    for (const a of d.link.alts) {
      const pr = a.value === '예' ? (a.mimic === '아니오' ? 6 : 5) : a.mimic === '예' ? 0 : 2;
      items.push({ kind: 'alt', id: a.id, path: p.id, claim: c, mimic: a.mimic, resolved: a.value === '예', priority: pr, text: a.text });
    }
    for (const x of p.premises) {
      const pr = x.if_wrong === '흉내' ? 1 : x.if_wrong === '망가짐' ? 4 : 3;
      items.push({ kind: 'premise', id: x.ref, path: p.id, claim: c, if_wrong: x.if_wrong ?? null, priority: pr });
    }
  }
  items.sort((a, b) => a.priority - b.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.path < b.path ? -1 : 1));
  return { claim: cid, order: items.map((i) => `${i.id}@${i.path}`), queue: items };
}

// 두 경로가 독립인가 (49 §2): 같은 명제 전제나 같은 관측 원천(토대 공유)에 기대면 독립이 아니다.
export function independent(state, a, b, helpers, ev = evaluate(state)) {
  const basis = (pid) => {
    const claimsSeen = new Set(), obsSeen = new Set();
    const walkPath = (p) => { for (const pr of p.premises) { if (state.obs.has(pr.ref)) obsSeen.add(pr.ref); else if (state.claims.has(pr.ref) && !claimsSeen.has(pr.ref)) { claimsSeen.add(pr.ref); for (const q of ev.livePaths.filter((x) => x.target === pr.ref)) walkPath(q); } } };
    const p = state.paths.get(pid);
    if (p && Array.isArray(p.premises)) walkPath(p);
    return { claims: claimsSeen, roots: helpers.foundation(state.obs, [...obsSeen]) };
  };
  const A = basis(a), B = basis(b);
  const sharedClaims = [...A.claims].filter((c) => B.claims.has(c));
  const idsB = new Set(B.roots.map((r) => r.id));
  const sharedObs = A.roots.filter((r) => idsB.has(r.id)).map((r) => r.id);
  const ia = helpers.independentSources(A.roots), ib = helpers.independentSources(B.roots);
  const all = helpers.independentSources([...A.roots, ...B.roots.filter((r) => !A.roots.some((x) => x.id === r.id))]);
  const originShared = all.known < ia.known + ib.known;
  const unknown = ia.unknown + ib.unknown > 0;
  let value = '예';
  const why = [];
  if (sharedClaims.length) why.push(`같은 명제 전제: ${sharedClaims.join(', ')}`);
  if (sharedObs.length) why.push(`같은 관측 원천: ${sharedObs.join(', ')}`);
  if (originShared && !sharedObs.length) why.push('같은 데이터셋·로트·시료·기기를 공유 (토대 공유, I06)');
  if (why.length) value = '아니오';
  else if (unknown) { value = '보류'; why.push('원천 미상 관측이 있어 독립을 확인할 수 없다'); }
  return { paths: [a, b], value, why };
}

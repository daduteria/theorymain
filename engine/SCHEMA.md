# K0 원장 스키마 (단계 B 최소판 + WP3)

2026-12-20 · 코드: `engine/ledger.mjs`, `engine/contracts/obs.mjs`, `engine/justify.mjs`(WP3) · 시험: `node engine/test.mjs`

## 1. 출처와 원칙

- **포크 원본:** theorymain `claude/awesome-galileo-ek70g8` 브랜치 커밋 `9d7edbd`의 `tools/ledger.mjs`(M0 커널, 1096줄). 원본 시험 `node tools/test.mjs` 47/47 통과(2026-12-20 실행, R).
- **가져온 것:** 정준 직렬화, sha256 해시 사슬(`prev`/`root`, 시작 = sha256(원장 이름)), 끝 해시 `head.json`, 줄지 않는 카운터 `meta.json`, 번호 사전 `namespaces.jsonl`, `apply` 단일 쓰기 길, 상태 비저장, 생성 문서 보호, 외부 스냅샷 동결, 사전등록·실행·판정 분리와 판정 재계산.
- **걷어낸 것:** 뇌과학 태그(DEF/HYP/OBS/THEORY/ANALOGY), 종 기본값과 종 간극, 문헌 식별자·서지 규칙, 속성 층(PROP)의 분자·특성 칸, 산문(theory/) 스캔, 용어(TERM) 층.
- **외부 코드:** make-bio-database는 복사하지 않는다. 고정 커밋 `fb53c5f`를 곁에 두고 `engine/adapters/biodb/biodb.mjs`가 부르기만 한다(D3 ④, 라이선스 확인 전).

## 2. 사건 종류

| 사건 | 필수 칸 | 메모 |
|---|---|---|
| `claim.add` | `id`, `type`, `text`; 경험적이면 `layer`, `context`(9칸) | `premises` 선택 |
| `claim.revise` / `claim.retire` | `id`, `why`; revise는 `revises`(seq), `set` | |
| `obs.add` | 관측 계약(3절) | |
| `obs.revise` / `obs.retract` | `id`, `why` | 철회한 관측은 근거 계산에서 빠진다 |
| `evid.add` | `id`, `obs`, `claim`, `stance`(supports·contradicts), `why` | 관측 종류별 허용 명제 유형(규칙 44) |
| `ext.add` | `id`, `mode`(snapshot·reference), `repo`, `path`, `sha256`, 판 고정 | snapshot = 원장 안에 복사해 동결. reference = 복사하지 않고 해시만, `root_env`가 가리키는 사본과 대조 |
| `prereg.add` / `run.add` / `prereg.judge` | M0와 같음. `target`은 명제 또는 관측 | 판정은 기준에서 다시 센다(규칙 37) |
| `path.add` (WP3) | `id`(PTH), `target`(CLM), `premises`[{`ref`(CLM·OBS), `role`(9종), `if_wrong`?(흉내·망가짐)}], `link`{`kind`(6종), `warrant`}, `joint`, `sufficiency`, `context` | 규칙 50–52 |
| `path.retire` | `id`, `why` | 규칙 20 |
| `assess.add` | `id`(ASM), `subject`{`kind`: premise·link·joint·sufficiency·cancel, `path`, `ref` 또는 `alt`}, `value`, `criterion`, `by`, `why`, `asof`; 선택 `transfer_why` | 사람의 판정. 같은 대상은 나중 판정이 이긴다. 규칙 53 |
| `defeat.add` | `id`(DEF), `kind`(rebut·undercut), `target`(rebut: CLM, undercut: {path}), `via`(PTH) | 규칙 54 |
| `alt.add` | `id`(ALT), `target`{path}, `text`, `mimic`{value 예·아니오·보류, why}, `shared`{value, why}, `source`(사람·목록 카드·X03) | 규칙 55 |
| `disc.add` | `id`(DSC), `alt`, `controls`(비면 거부; OBS·CLM 또는 `design:` 참조), `result`(가름·가를 수 없음·보류), `criterion`, `by`, `why`; 선택 `numbers`{delta, sigma, z=1.96} | 수치가 있으면 \|Δ\| > z·σ 로 다시 센 값과 사람 판정이 같아야 한다. 규칙 56 |
| `override.add` | `id`(OVR), `target`(CLM), `by`, `why`, `asof` | 규칙 57 |

## 3. 관측 계약과 네 갈래 근거 지위

모든 관측은 아래 키를 **반드시** 가진다. 값은 `null`일 수 있다(null = 모른다/보고되지 않았다, 키 없음 = 계약 위반).

`quantity`, `value`, `unit`, `uncertainty`, `conditions`, `origin{group, dataset, instrument, lot, sample, method_class}`, `version`, `scope`, `source{ext, locator}` (+ 계산이면 `execution`, 파생이면 `derived_from`)

| 근거 지위 (`statusOf`) | `kind` | `execution` | 근거가 될 수 있는 명제 유형 |
|---|---|---|---|
| 실측 | measured | 없어야 함, `source` 필수 | 모두 |
| 결정론 계산 | simulated | `mode: deterministic`, `seed: null`, `inputs_status: measured` | 근사·가설·형식 (경험적 ✗) |
| 확률론 계산 | simulated | `mode: stochastic`, 정수 `seed`, `replicates ≥ 1`, `uncertainty` 필수 | 근사·가설·형식 (경험적 ✗) |
| 가상 시나리오 | hypothetical | 있으면 결정론/확률론 조건 동일, `inputs_status ≠ measured` | 가설·형식만 |

- 계산 결과의 종류는 **입력 기원**이 정한다. 입력이 모두 실측일 때만 simulated, 하나라도 가정·추상·미기록이면 hypothetical(규칙 45). 계산이 근거를 승격하지 않는다(theory 42, I14).
- 파생으로 근거 지위가 올라가지 않는다(가상 → 실측 파생 거부, 규칙 45).
- `execution.input_sha256`은 원장에 등록한 외부 자료(EXT)의 해시와 같아야 한다(규칙 41).

## 4. 규칙 번호표

이식한 규칙은 M0 번호를 그대로 쓴다(옛 번호 → 새 번호 대응 = 항등). 새 규칙은 40번부터.

| 규칙 | 내용 | 출처 | 거부 고정물 |
|---|---|---|---|
| 1 | 번호 중복, 빈 text | M0 1 | 01 |
| 2 | 전제가 실재 | M0 2 (근거 칸 부분은 규칙 48로 옮김) | 80 |
| 3 | 전제 순환 없음 | M0 3 | 04 |
| 7 | 상태(status·verified·approved·supported) 저장 금지 | M0 7 | 07 |
| 13 | 사슬: 정준 직렬화·seq 연속·prev 연결·root 재계산 | M0 13 | 10·11·12·13 |
| 14 | 끝 해시 = 마지막 root | M0 14 | 14·15 |
| 15 | 카운터 > 쓰인 최대 번호 | M0 15 | 16 |
| 16 | 번호 사전에 있는 모양만 | M0 16 | 17 |
| 18 | 생성물 = 원본에서 다시 만든 것 | M0 18 | 19 |
| 20 | revise·retire·retract에 why, 대상 실재 | M0 20 | 21·78 |
| 31 | 외부 자료 동결·판 고정 (reference 모드 추가) | M0 31 | 38·39·79 |
| 34 | 사전등록 형식 (가려짐, 기준, 동등성 여유) | M0 34 | 45·47 |
| 35 | 실행 기록: 사전등록 뒤, 판결 칸 금지, 입력 동결 | M0 35 | 43·44 |
| 36 | 판정 형식, 가려지지 않으면 exploratory | M0 36 | 46 |
| 37 | 판정 = 기준에서 다시 센 값 | M0 37 | 42 |
| 40 | 명제 유형·층·맥락 9칸 | 새 | 50·51·52 |
| 41 | 관측 종류 어휘와 종류별 필수 (실측의 출처, 계산의 실행 기록, 입력 고정) | 새 | 53–57 |
| 42 | 연결 키: 출처·조건·단위·버전·불확실성·적용 범위·원천 6칸 | 새 | 58–63 |
| 43 | derived_from 실재·순환 없음 | 새 | 64·65 |
| 44 | 관측 종류별 근거 역할 (I14) | 새 | 66·67·68 |
| 45 | 입력이 실측이 아니면 hypothetical, 파생으로 지위 상승 금지 | 새 | 69·70·71 |
| 46 | 결정론 seed 없음 / 확률론 정수 seed·반복·퍼짐 | 새 | 72–75 |
| 48 | 근거 연결: 실재·stance·why | 새 | 76·77 |
| 50 | 경로 형식: 대상 실재, 링크 종류·보증, 역할 9종, 전제 실재·중복(I12)·자기 전제, if_wrong 어휘 | 새 (WP3) | 150–153·179·183 |
| 51 | 빈 전제 묶음은 형식 명제만 (I09) | 새 (WP3) | 154 (수용 a6) |
| 52 | 전제 자리의 근거 지위 (I14·I04): 가상·반사실 역할 금지, 관측 종류별 대상 유형, 근사는 모형·근사 역할만, 가설은 경험적 주장의 전제 불가 | 새 (WP3) | 155–159 |
| 53 | 판정 형식: 대상 실재, 대상별 값 어휘, 기준·판정자·이유·날짜 | 새 (WP3) | 160–164·180·181 |
| 54 | 반박 형식: 종류, via 실재, 대상 실재 | 새 (WP3) | 165·166·182 |
| 55 | 대안 형식: 경로 실재, mimic·shared 3값과 이유 (I19) | 새 (WP3) | 167–169 |
| 56 | 판별 형식: 대조군 비면 거부 (I18), 대조군 실재, 수치 재계산 일치 | 새 (WP3) | 170–172 (수용 a8) |
| 57 | 보류 넘기기: 대상 실재, 누가·왜·언제 (I20) | 새 (WP3) | 173·174·184 |

거부 고정물 150–184번은 WP3 규칙 50–57 과 그 주변(1·15·16·20)이다. 거부 고정물 81–149번은 개별 검사 자리 보강분이다(`engine/verify/mutate_checker.mjs --sites`가 찾은 빈 자리마다 하나). 위 표에는 대표 고정물만 적었다.

M0에서 가져오지 않은 규칙: 4·5·6·8·9·10·11·12·17·19·21–30·32·33 (뇌과학 태그·종·문헌·속성 층·산문). 21개 이식 거부 고정물의 `ported_from` 칸에 M0 고정물 번호가 있다.

## 5. 계산되는 값 (저장하지 않음)

- `foundation(ids)`: `derived_from`을 끝까지 따라가 뿌리 관측을 모은다.
- `independentSources(roots)`: dataset·lot·sample·instrument 중 하나라도 같으면 같은 원천(I06). 원천 칸이 모두 비면 '미상'으로 세어 구간 `[min, max]`.
- `claimEvidence(claim)`: 근거 상태(`no-evidence`, `no-measured-evidence`, `conflicting`, `contradicted`, `evidence-linked`, `retired`)와 관측 종류별 개수. 이것은 **근거가 걸렸는지**의 상태이지 참·거짓 판정이 아니다.

### 5.1 정당화 계산 (WP3, `engine/justify.mjs`)

3값(예·아니오·보류). 경로 안은 AND, 경로 사이는 OR. 판정이 없으면 보류. 모든 보류에는 어느 판정이 비었는지 이유가 붙는다.

| 값 | 계산 |
|---|---|
| 전제 | 사람 판정(허용·조건부 → 예, 보류 → 보류, 부적격·해당 없음 → 아니오, 없음 → 보류) AND 전제 명제의 현재 값 AND 철회 여부. 대상·종·시료_매트릭스·관심량이 다르면 `transfer_why` 없이는 보류 (I07) |
| 링크 | 판정(적용 가능·미해결·잘못된 연결, 없음 → 보류) AND 붙은 대안 모두 해결 AND undercut 없음 |
| 대안 해결 | 판별 `가름` → 해결. `shared=예`는 상쇄 조건 판정 `성립`일 때만 해결, 없거나 보류면 보류 (I19). `mimic=아니오`면 해결. 그 밖은 보류 (I17) |
| 공동 조건 | 전제 하나면 예. 둘 이상이면 판정 필요 |
| 충분성 | 판정 필요 |
| 명제 값 | 살아 있는 경로들의 OR. 최소 고정점(모두 아니오에서 시작)이라 순환만으로는 예가 안 된다 (I10). 보류에 넘김이 있으면 예 + 넘김 표지, 표지는 그 명제에 기댄 하위 결론으로 전파 (I20) |
| 현재 지지 (축 4) | 범위 있는 지지 / 상충(예 + 심사된 반대 경로 rebut) / 반박(예 아님 + 심사된 rebut) / 보류 / 지지 없음 / 철회. 심사 안 된(예가 아닌) 반대 경로의 rebut 은 반영하지 않는다 (I15) |
| `ceiling(Q)` | Q와 그 전제 닫힘 안에서 층이 있는 명제 중 범위 있는 지지인 가장 높은 층(판독값 < 관찰 < 효과 < 기전). 위층마다 상태·막은 대안·이유 |
| `reviewQueue(Q)` | 흉내 예 미해결 대안 → if_wrong=흉내 전제 → 흉내 보류 대안 → 나머지 전제 → if_wrong=망가짐 전제 → 해결된 대안. 순서만, 판정에 영향 없음 |
| `independent(A, B)` | 같은 명제 전제, 같은 뿌리 관측, 같은 데이터셋·로트·시료·기기 공유(토대 공유) → 아니오. 원천 미상 → 보류 |

CLI: `node engine/ledger.mjs status|ceiling|review <CLM> [--json]`, `independent <PTH> <PTH> [--json]`. 생성 문서 STATUS.md 에 경로가 있으면 정당화 표가 붙는다.

결과(사전등록 판정)는 이 계산에 들어가지 않는다 — 결과 방향이 전제 자격을 바꾸지 않는다(I01, theory 42).

### 5.2 판정 보고서 · 변경 영향 · 과거 시점 (WP4, `engine/report.mjs`)

K0 는 매번 전량 재계산한다(국소 갱신 없음). 그래서 원장 안에는 '미평가 영역'이 없다. 원장 밖 의존은 알 수 없다는 문장이 보고서마다 고정으로 들어간다.

| 계산 | 정의 |
|---|---|
| `asof <spec>` | 사건 로그를 그 시점까지만 재생한 모든 명제의 상태(지지·넘김·상한·경로 값). spec = `last` · `last-N` · seq · ISO 시각 |
| `impact <spec>` | seq 사건 직전과 직후 상태의 차이. `impact <ops.json>`은 덧붙이지 않는 미리보기이며, 규칙을 어기면 거부한다 |
| 바뀐 주장 | 현재 지지 또는 넘김이 달라진 명제 |
| 막힌 경로 | 예 → 예 아님 |
| 살아남은 독립 경로 / 독립 대안 없음 | 막힌 경로의 대상 명제에 아직 예인 경로가 있나 |
| 토대 공유 | 함께 막힌 경로 쌍이 `independent` 아니오 |
| 하위 주장 | 상태·상한이 바뀐 명제를 전제로 쓴 결론(전이). 경로만 막히고 상태가 그대로인 명제는 번지지 않는다 |
| 요약 | 재검토 = 바뀐 주장 ∪ 하위 주장, 유지 = 경로가 막혔으나 그대로인 명제, 독립 대안 없음 |
| `report <CLM>` | 판정 보고서: 첫 줄 "지지 층 · 막힌 층 · 남은 대안 N · 넘김 M", 층별 표, 막은 대안과 풀 조건, 경로·근거, 검토 순서, 보류·넘김, 한계 |

원천 철회: 전제 관측의 `derived_from` 위쪽에 철회된 원천이 있으면 그 전제는 아니오(I06 "원천을 철회하면 함께 재심사").

샘플: `node engine/samples/make_samples.mjs` → `docs/generated/samples/`(합성). 시험이 다시 만들어 바이트를 대조한다.

## 6. NMR 판정 기록 계약 (`engine/adapters/nmr/`)

`rules4.py`(R-A..R-E)를 고치지 않고 Node로 다시 구현하고, 단계 A 반례 5개를 막는 R-F..R-J를 더했다. 등록부는 EXT-0001 스냅샷에서 읽고, 기준 적용 범위는 `criteria_scope.json`(등급 D).

| 규칙 | 막는 것 |
|---|---|
| R-F | 등록되지 않은 `method_id` |
| R-G | `method_id` 명세와 nucleus·dimensionality 불일치 |
| R-H | 역할별 결과 어휘 밖 값, 역할과 alt_kind 불일치 |
| R-I | `observation.assignment_used` 없음·참거짓 아님 |
| R-J | 적용 범위 밖 기준 인용, 판정에 필요한 기준 칸 누락 |

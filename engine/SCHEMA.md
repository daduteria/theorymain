# K0 원장 스키마 (단계 B 최소판)

2026-12-20 · 코드: `engine/ledger.mjs`, `engine/contracts/obs.mjs` · 시험: `node engine/test.mjs`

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

거부 고정물 81–149번은 개별 검사 자리 보강분이다(`engine/verify/mutate_checker.mjs --sites`가 찾은 빈 자리마다 하나). 위 표에는 대표 고정물만 적었다.

M0에서 가져오지 않은 규칙: 4·5·6·8·9·10·11·12·17·19·21–30·32·33 (뇌과학 태그·종·문헌·속성 층·산문). 21개 이식 거부 고정물의 `ported_from` 칸에 M0 고정물 번호가 있다.

## 5. 계산되는 값 (저장하지 않음)

- `foundation(ids)`: `derived_from`을 끝까지 따라가 뿌리 관측을 모은다.
- `independentSources(roots)`: dataset·lot·sample·instrument 중 하나라도 같으면 같은 원천(I06). 원천 칸이 모두 비면 '미상'으로 세어 구간 `[min, max]`.
- `claimEvidence(claim)`: 근거 상태(`no-evidence`, `no-measured-evidence`, `conflicting`, `contradicted`, `evidence-linked`, `retired`)와 관측 종류별 개수. 이것은 **근거가 걸렸는지**의 상태이지 참·거짓 판정이 아니다. 층별 주장 상한(WP3)은 아직 없다.

## 6. NMR 판정 기록 계약 (`engine/adapters/nmr/`)

`rules4.py`(R-A..R-E)를 고치지 않고 Node로 다시 구현하고, 단계 A 반례 5개를 막는 R-F..R-J를 더했다. 등록부는 EXT-0001 스냅샷에서 읽고, 기준 적용 범위는 `criteria_scope.json`(등급 D).

| 규칙 | 막는 것 |
|---|---|
| R-F | 등록되지 않은 `method_id` |
| R-G | `method_id` 명세와 nucleus·dimensionality 불일치 |
| R-H | 역할별 결과 어휘 밖 값, 역할과 alt_kind 불일치 |
| R-I | `observation.assignment_used` 없음·참거짓 아님 |
| R-J | 적용 범위 밖 기준 인용, 판정에 필요한 기준 칸 누락 |

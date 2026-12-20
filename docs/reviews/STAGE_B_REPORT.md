# 단계 B 보고서 — K0 커널과 참조 어댑터 (D3 ④)

2026-12-20 · 브랜치 `claude/determined-einstein-okvcgt` · 증거 등급: C(코드 확인) / D(문서) / T(테스트 정의, 미실행) / R(실행 확인) / U(미확인)

## 0. 요약

- **D3 ④로 진행했다.** M0 원장을 도메인 중립으로 포크해 `engine/ledger.mjs`를 만들었고(632줄, 외부 의존성 0), make-bio-database는 **복사하지 않고** 고정 커밋 `fb53c5f`를 확인한 뒤 부르는 어댑터로 연결했다. LICENSE 파일이 없으므로(2026-12-20 확인) 사용 권한은 아직 U다.
- **시험 결과 (R):** `node engine/test.mjs` 134/134 통과. 내역: 거부 121(M0 이식 21 포함), 수용 5, 기대 7. 규칙 23개가 각각 자기 고정물에 걸린다. 규칙을 하나씩 끄면 23/23 모두 시험이 빨개진다. 오류를 내는 개별 검사 자리 116곳 중 113곳(97.4%)을 하나씩 끄면 시험이 빨개진다. 처음 측정은 47곳(40.5%)이었고, 빈 자리마다 거부 사례를 더해 올렸다.
- **NMR 검증기 결함 5개를 반례로 등록하고 막았다(R).** R-F..R-J를 Node 계약에 더했다. 실제 4차 판정 기록 53,200건을 다시 뽑아 대조했고(시험 묶음 35,040건은 RESULTS.md와 같은 수), 결과는 다음과 같다.
  - 새 규칙에 걸린 기록 0건
  - 원래 Python 규칙과 Node 재구현의 판단 불일치 0건(변조 기록 13,176건 포함)
  - `rules4.py`와 실험 결과 파일은 고치지 않았다.
- **근거 지위 네 갈래를 분리했다.** 실측, 결정론 계산, 확률론 계산, 가상 시나리오다. 관측 종류는 계산이 아니라 **입력 기원**이 정한다. make-bio-database의 'measured-kinetics' 시나리오도 입력 25개 중 실측이 4개뿐이어서 hypothetical로 분류된다. 계산은 근거를 승격하지 않는다(theory 42, I14).
- **연결 키를 강제한다.** 모든 관측은 출처, 조건, 단위, 버전, 불확실성, 적용 범위, 원천 6칸 키를 가져야 한다. 모르면 null을 쓰고, 키가 없으면 거부한다.

## 1. 사용자 지시별 결과

| 지시 | 결과 | 등급 | 근거 |
|---|---|---|---|
| 1. 기존 엔진·실험 결과를 바꾸거나 손상하지 않는다 | `git status`: `experiments/` 아래 추적 파일 변경 0. NMR 2·3·4차 기존 시험 모두 실패 0. M0 원본 시험 47/47. make-bio-database 시험 572/572이고 작업 트리 변경 0 | R | 로그 00·07·08, 6절 |
| 2. M0 도메인 중립 거부 사례 21개 이식 | 21개 모두 새 사건 형식으로 옮겼다(`ported_from` 칸에 M0 번호). 모두 기대 규칙으로 거부된다 | R | 로그 03, `engine/SCHEMA.md` 4절 |
| 3. NMR 검증기 결함 5개를 반례 등록 후 해결 | 반례 6개(R-J 2개)가 Node 계약에서 기대 코드로 거부되고, Python `rules4.py`에서는 통과한다(결함이 실재했다는 기록). 실제 기록 53,200건은 새 규칙에서 거부 0 | R | 로그 05, 3절 |
| 4. 실측·결정론·확률론·가상 구분 | `statusOf()`로 네 갈래를 계산하고, 규칙 41·44·45·46으로 강제한다. 거부 고정물 18개 | R | 2절 |
| 5. 출처·조건·단위·버전·불확실성·적용 범위 연결 | 관측 계약의 필수 키(규칙 42). 키 누락, 형식 오류, 없는 출처를 가리키는 경우의 거부 고정물 12개 | R | `engine/contracts/obs.mjs` |
| 6. 기존 불변식·평가 기준 유지, 새 연결부 의미 보존을 독립 검증 | 이식 규칙은 M0 번호와 의미를 그대로 쓴다. 독립 검증 4개를 했다: Python 대조, 어댑터 대 CLI·직접 호출 대조, 규칙 끄기, 씨앗 재현 | R | 4절 |
| 7. 실행 결과·로그·변경 파일·남은 결함 보고 | 이 문서 5·6·7절, 로그는 `docs/reviews/stage_b_logs/` | – | |

## 2. 무엇을 만들었나

### 2.1 K0 원장 (`engine/ledger.mjs`, `engine/contracts/obs.mjs`)
- **M0에서 그대로 가져온 것:** 정준 직렬화, 해시 사슬, 끝 해시, 줄지 않는 카운터, 번호 사전, `apply` 단일 쓰기 길, 상태 비저장, 생성 문서 보호, 사전등록·실행·판정 분리와 판정 재계산.
- **걷어낸 것:** 뇌과학 태그, 종 기본값, 문헌 식별자, 속성 층, 산문 스캔. `grep`으로 엔진 코드에 mouse·DOI·theory/가 없음을 확인했다(C). `species`는 어댑터에서 화학종을 뜻한다.
- **새 사건:** `obs.add/revise/retract`, `evid.add`. `claim.add`는 유형, 층, 맥락 9칸을 받는다. `ext.add`에는 `reference` 모드를 더했다(복사하지 않고 고정 판의 해시만 기록).
- **새 규칙 40–48:** 번호표는 `engine/SCHEMA.md` 4절.

| 근거 지위 | 종류 | 실행 조건 | 근거가 될 수 있는 명제 |
|---|---|---|---|
| 실측 | measured | 실행 기록 없음, 출처 필수 | 모두 |
| 결정론 계산 | simulated | seed 없음, 입력 모두 실측 | 근사·가설·형식 |
| 확률론 계산 | simulated | 정수 seed, 반복 ≥ 1, 퍼짐 필수, 입력 모두 실측 | 근사·가설·형식 |
| 가상 시나리오 | hypothetical | 입력에 가정·추상·미기록이 하나라도 있음 | 가설·형식 |

- **계산되는 값:** 원천 닫힘 `foundation`, 독립 원천 구간 `independentSources`, 명제별 근거 상태. `independentSources`는 처음 구현에서 공유가 전이될 때(A~B, B~C) 묶지 못하는 결함이 있었다. 합집합 찾기로 고쳤고, 기대 고정물 x7로 고정했다.

### 2.2 씨앗 원장 (`data/ledger/`, 15사건)

| 번호 | 내용 | 근거 지위 |
|---|---|---|
| EXT-0001 | NMR 4차 방법 능력 표·기준 등록부 스냅샷 (`f3698a1`, 원장 안에 동결) | – |
| EXT-0002·0003 | make-bio-database 시나리오 2개 참조 (`fb53c5f`, 복사 없음, 해시만) | – |
| EXT-0004 | nmrshiftdb2withsignals.sd 참조 (sha256 `0e866883…`, NMR 1–4차와 같은 파일) | – |
| OBS-0001 | nmrshiftdb2 레코드 20026468의 13C 이동 11개. 용매·온도·자기장·배정 방법은 null(레코드에 미보고) | 실측 |
| OBS-0002 | GTP 재생 시나리오 60 s cAMP 2297.20 분자 (입력 기원: 가정 7, 미기록 14) | 가상 시나리오(결정론) |
| OBS-0003 | 같은 실행의 GTP 저장소 끝값 15.26 | 가상 시나리오(결정론) |
| OBS-0004 | 출생-사멸 시나리오 끝 분자 수 분포 [48, 42, 42, 37, 25], seed 20261009, sd 8.64 | 가상 시나리오(확률론) |
| CLM-0001 | 레코드에 이동값 4개가 기록돼 있다 (경험적, 판독값 층) ← OBS-0001 | |
| CLM-0002 | 이 모형은 cAMP를 시작값보다 많이 쌓는다 (가설) ← OBS-0002 | |
| PRE-0001 | cAMP_final ≥ 1000. **가려지지 않음**(단계 A에서 이미 봄) → 판정 agree, 탐색으로 표시 | |

- 위 표는 생성 문서 `data/ledger/STATUS.md`에서 계산된다.
- 씨앗은 `engine/seed/make_seed.mjs`로 만든다. 다시 만들면 사건 파일, 스냅샷, `log.jsonl`, `head.json`, `meta.json`, `STATUS.md`가 바이트까지 같다(R).

### 2.3 make-bio-database 참조 어댑터 (`engine/adapters/biodb/biodb.mjs`)
- `open()`이 HEAD = `fb53c5f`인지, 추적 파일 변경이 없는지 확인한 뒤 `createRequire`로 부른다. 다르면 부르지 않는다.
- **결정론:** `core.simulateRate`, 입력 기원은 `judicial/scene_origin.sceneOrigin`.
- **확률론:** `orchestrator.runEnsemble`. seed를 기록하고, 분포 요약과 sd를 낸다.
- **관측 판정:** `judicial/obs_compare.verdict`의 원자료만 쓴다. 저쪽 꼬리표(CONSISTENT 등)는 `external_label`로 이름을 바꿔 판결 칸과 분리한다. 실행기 출력에 판결 칸을 두지 않는다는 M0 규칙 35 때문이다.
- 저쪽 `hypothetical` 표시는 쓰지 않는다. 기본 실행(시나리오 없음)을 `false`로 적지만 그 기본값도 실측이 아니기 때문이다.

### 2.4 NMR 판정 기록 계약 (`engine/adapters/nmr/`)

| 결함 (단계 A 반례) | 새 규칙 | 반례 고정물 | Python rules4 | Node 계약 |
|---|---|---|---|---|
| 등록되지 않은 method_id 통과 | R-F | `RF_unregistered_method_id` | 통과 | 거부 R-F(+R-J) |
| method_id와 nucleus·dimensionality 불일치 통과 | R-G | `RG_method_spec_mismatch` | 통과 | 거부 R-G |
| 결과 "아마도" 통과 | R-H | `RH_result_outside_vocab` | 통과 | 거부 R-H |
| assignment_used 없음(R-C 무력화) | R-I | `RI_missing_assignment_used` | 통과 | 거부 R-I |
| 판정에 MATCH-M 하나만 인용 | R-J | `RJ_judgment_with_match_only` | 통과 | 거부 R-J |
| (추가) 거울상 기준을 위치 이성질체에 인용 | R-J | `RJ_criterion_out_of_scope` | 통과 | 거부 R-J |

- 기준 적용 범위 `criteria_scope.json`은 우리가 새로 쓴 등록부다. criteria.json의 rule 문장과 judge4.py의 인용 방식에서 옮겼고, 등급은 D다.
- 기존 거부 고정물 `RE_retired_criterion_for_judgment`는 R-E와 함께 R-J에도 걸린다. 그 고정물의 인용 기준 묶음(PRED-P1, OVERLAP v1)이 판정에 필요한 칸을 채우지 못하기 때문이다. 정당한 부수 거부로 출력에 남긴다.

## 3. 독립 검증 (새 연결부의 의미 보존)

| 검증 | 방법 | 결과 | 등급 |
|---|---|---|---|
| Node 재구현 = Python rules4 | 고정물 16건, 실제 기록 549건 × 변조 24종 = 13,176건을 두 구현에 넣고 규칙 코드 비교 | 불일치 0. Python이 낸 코드 분포 R-A 188 · R-B 2745 · R-C 1251 · R-D 1656 · R-E 3568 (다섯 규칙 모두 대조됨) | R |
| 새 규칙이 실제 기록을 막지 않는가 | 4차 판정 기록 전체를 다시 뽑음(`judge4.validate_judgment` 이름만 감싸 기록을 받음): 4구성 × (개발 4,464 + 시험 8,760 + 사후 76) = 53,200건 | 새 규칙 거부 0, Python 거부 0, 레거시 불일치 0. 시험 묶음 35,040건은 RESULTS.md와 같은 수 | R |
| 어댑터 값 = 직접 호출 = 저쪽 CLI = 부록 | `biodb_check.mjs` 22항목 | cAMP 2297.20(세 경로 일치), 기본 실행 ATP 0.05 s · GTP 0.1 s · S000005 0.051 s(부록과 같음), 같은 입력 두 번 같은 바이트, 같은 seed 같은 분포, seed 7은 다른 분포 [25, 41, 44, 37, 36] | R |
| 고정 커밋 강제 | 다른 커밋 사본, 추적 파일을 고친 사본으로 `open()` 호출 | 둘 다 거부 | R |
| 복사하지 않았다 | `engine/` 전체를 make-bio-database 소스의 40자 이상 줄 18,220개와 대조 | 연속 3줄 이상 같은 덩어리 0. 한 줄 일치 2개는 관용구(`clone`, `die` 한 줄 함수) | R |
| 시험이 규칙을 지키는가 | 규칙을 하나씩 오류에서 경고로 강등하고 시험 실행 | 23/23 규칙에서 시험이 빨개짐 | R |
| 개별 검사 자리 | 오류를 내는 호출 자리 116곳을 하나씩 끔 | 113/116 (97.4%). 처음 47/116(40.5%) → 빈 자리용 거부 사례 69개 추가(81–149번). 남은 3곳은 같은 규칙의 다른 검사가 함께 걸려 가려진다(6절 #1) | R |
| 씨앗 재현 | 씨앗 사건을 다시 만들어 빈 원장에 적용 | 원장 파일 4개 바이트 동일 | R |

## 4. 실행 로그

`docs/reviews/stage_b_logs/`:

| 파일 | 명령 | 결과 |
|---|---|---|
| `00_m0_origin_test.log` | M0 원본 `node tools/test.mjs` | 47/47 |
| `01_ledger_check_no_env.log` | `node engine/ledger.mjs check` (참조 사본 없이) | error 0 · warn 3 (참조 대조 U) |
| `02_ledger_check_with_refs.log` | 같은 명령, `BIODB_ROOT`·`NMRSHIFTDB_ROOT` 설정 | error 0 · warn 0 |
| `03_engine_test.log` | `node engine/test.mjs` | 134/134 |
| `04_biodb_check.log` | `node engine/verify/biodb_check.mjs` | 22/22 |
| `05_nmr_parity_real.log` | `node engine/verify/nmr_parity.mjs <실제 기록>` | 고정물 16 · 변조 13,176 · 실제 53,200, 실패 0 |
| `06_mutate_checker.log` | `node engine/verify/mutate_checker.mjs` (+ `--sites`) | 23/23 · 자리 113/116 |
| `07_biodb_unit_summary.log` | make-bio-database `node --test tests/*.test.mjs` | 572/572 |
| `08_nmr_existing_tests.log` | NMR 2·3·4차 `test_rules.py` | 실패 0 |

실제 판정 기록 파일(53,200줄, 11 MB 남짓)은 커밋하지 않았다. `python -B engine/verify/nmr_dump_records.py <p4.pkl> <출력>`으로 다시 만든다. p4.pkl sha256은 `49282a13…`(재현 감사 AUDIT.md의 원 빌드)이고, 이 실행에서 나온 기록 파일 sha256은 `2b6ea5f2a255a1e7…`이다.

## 5. 변경 파일

**새로 만든 파일**
- `engine/ledger.mjs`: 원장·검사기·생성기(CLI: check, build, apply, read, foundation)
- `engine/contracts/obs.mjs`: 관측 계약, 네 갈래 근거 지위
- `engine/test.mjs`: 거부·수용·기대 실행기와 바닥값
- `engine/SCHEMA.md`: 사건, 계약, 규칙 번호표(M0 대응)
- `engine/fixtures/gen.mjs`, `engine/fixtures/{rejections 121, accept 5, expect 7}/`, `engine/fixtures/FLOOR.json`
- `engine/seed/make_seed.mjs`, `engine/seed/ops_seed.json`
- `engine/adapters/biodb/biodb.mjs`
- `engine/adapters/nmr/contract.mjs`, `criteria_scope.json`, `fixtures/{reject 6, accept 1}/`
- `engine/verify/biodb_check.mjs`, `nmr_parity.mjs`, `rules4_batch.py`, `nmr_dump_records.py`, `mutate_checker.mjs`
- `data/ledger/{log.jsonl, head.json, meta.json, namespaces.jsonl, STATUS.md, ext/EXT-0001.json}`
- `.github/workflows/engine-check.yml`: GitHub Actions에서 커밋 54db21c로 실행, 성공(R)
- `docs/reviews/STAGE_B_REPORT.md`(이 문서), `docs/reviews/stage_b_logs/`

**고친 파일**
- `docs/DECISIONS.md`: D3 결정됨(④, 복사 없음), Node·상태 비저장 확정
- `docs/plan/WP1_KERNEL_BASE.md`: 작업 단계 6개 완료 표시, vendor 복사 계획을 대체
- `docs/plan/WP2_OBSERVATION_EVIDENCE.md`: 진행 절 추가
- `docs/ROADMAP.md`: P1 진행 줄
- `docs/REPORTS.md`: 이 보고서 한 줄

**고치지 않은 것:** `experiments/` 전체, `sources/`, M0 브랜치, make-bio-database 사본.

## 6. 남은 결함과 한계

| # | 내용 | 영향 | 다음 |
|---|---|---|---|
| 1 | 검사 자리 3곳(`ledger.mjs` 번호 사전 없음 178, 참조 절대 경로 275, criteria 키 없음 381)은 꺼도 시험이 통과한다. 같은 변조를 같은 규칙 번호의 다른 검사가 잡기 때문이다(거부 자체는 유지). 시험은 규칙 번호만 보고 메시지는 보지 않는다 | 그 검사 문구가 바뀌거나 빠져도 거부는 남지만 이유 표시는 못 지킨다 | 고정물에 기대 메시지 조각을 더한다 |
| 2 | make-bio-database 사용 권한 미확인(LICENSE 없음) | 복사·배포 불가. 참조 호출도 저장소 소유자 확인이 필요하다 | 사용자·소유자 확인 |
| 3 | 참조 외부 자료(EXT-0002–0004)는 사본이 없으면 대조하지 못한다(경고, U). CI에서는 대조하지 않는다 | 다른 기계에서는 해시 대조가 빠진다 | 사본 위치 규약 또는 소유자 허락 뒤 스냅샷 |
| 4 | `criteria_scope.json`(R-J 범위)은 등급 D. 우리가 judge4.py 인용 방식에서 옮긴 것이고 분야 전문가 검토가 없다 | R-J가 틀린 범위를 강제할 수 있다 | 전문가 검토(B3 평가 때) |
| 5 | NMR 계약은 독립 검증기다. 4차 판정 기록은 원장 사건(obs/claim)으로 들어가지 않았다 | 판정 기록과 원장의 근거 상태가 아직 이어지지 않는다 | WP3에서 판별 사건(ALT·DISC)과 함께 |
| 6 | 어댑터는 시나리오가 있는 실행만 관측으로 낸다. 기본 실행(db 기본값)의 입력 기원은 sceneOrigin이 세지 않는다 | 기본 실행 값을 관측으로 등록할 수 없다 | 저쪽 기본값 기원 표를 읽는 경로 |
| 7 | 확률론 요약은 표본 평균·sd·최소·최대뿐(n = 5). 신뢰구간, 수렴 판단 없음 | 퍼짐을 과소평가할 수 있다 | X02 불확도 |
| 8 | `obs_compare` 결과는 원자료로만 받고 원장 사전등록·판정과 아직 잇지 않았다 | 관측 판정 기능은 호출만 검증됨 | WP3 |
| 9 | 층별 주장 상한(D8 본체), 판별·대조군(I17–I19)은 미착수. 사례가 있는 불변식은 I06·I12(일부)·I13(일부)·I14·I16뿐 | G1 관문 미달 | P1 남은 일 |
| 10 | EXT-0004의 `retrieved`는 이 사본의 파일 시각(2026-12-19)이다. 실제 첫 내려받은 날은 U | 출처 날짜가 정확하지 않을 수 있다 | 다음 내려받기 때 기록 |
| 11 | 사건 `at` 시각의 순서는 검사하지 않는다(M0도 같음). 씨앗은 고정 시각을 쓴다 | 시각 위조를 막지 못한다 | 필요해지면 규칙 추가 |
| 12 | M0 규칙 21(철회된 명제를 전제로 쓰면 경고)은 옮기지 않았다 | 철회 전파 경고가 없다 | WP4 철회 영향에서 |
| 13 | 시험 실행 중 Python 캐시(`__pycache__`, git 무시 대상)가 `experiments/nmr_pilot4/`에 다시 써졌다. 추적 파일은 그대로다 | 없음(캐시). 이후 실행은 `-B`로 막았다 | – |

## 7. 사용자 결정이 필요한 것

- make-bio-database 사용 권한(6절 #2). 확인 전까지 지금 방식(고정 커밋 참조, 복사 없음)을 유지한다.
- 이어서 할 일: P1의 ③(판별·층별 상한, WP3)으로 갈지, 단계 B의 남은 결함(#1·#5)을 먼저 메울지.

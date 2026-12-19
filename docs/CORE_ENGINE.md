# 핵심 엔진 설계 v0.1: 근거 커널 K0

2026-12-20 · 지위: 설계 초안. 아직 구현하지 않았다.

## 1. 한 문장 정의

> **"이 결론은 지금 어떤 근거로, 어디까지 말할 수 있는가. 근거 하나가 무너지면 무엇을 다시 봐야 하는가"를 계산하는 원장.**

이 엔진은 이론 42의 핵심을 실행 가능한 형태로 옮긴 것이다. 42의 핵심은 **결과의 성패와 전제의 정당화 자격이 별개의 축**이라는 것이다.

엔진이 하지 않는 것:
- 진리 판정
- 실험 대체
- 규제 적합성 인증

엔진은 **판단에 필요한 구조를 계산**할 뿐이다. 판정은 사람(권한자)이 내린다.

## 2. 왜 이것이 핵심인가

F1–F9 아홉 기능(theory 17 §3, business BR01-04) 가운데 F7(검증·정당화)과 F8(근거·영향 추적)은 다른 모든 기능의 출력을 받아서 "그래서 무엇을 주장할 수 있는가"로 바꾸는 자리다.

| 기능 | 엔진과의 관계 |
|---|---|
| F1 구조화 | 엔진의 입력 형식이다 |
| F2 모델·시뮬레이션 | 엔진에서는 `simulated` 관측이다 |
| F3 측정 | 엔진에서는 `measured` 관측이다 |
| F5 가설 생성 | 엔진에서는 `hypothesis` 주장이다 |
| F7 검증·정당화, F8 추적 | **엔진 자체다** |

나머지 기능은 모두 이 커널에 **붙는다**. 붙는 순서는 [ROADMAP](ROADMAP.md)의 확장 목록에 있다.

이 커널은 다른 이론 축보다 이미 구현된 재료가 많고(3절), 차별점(42)도 여기에 있다.

## 3. 새로 만들지 않는다: 재료 세 개

| 재료 | 이미 있는 것 | 없는 것 (K0가 더할 것) |
|---|---|---|
| **theorymain M0 커널** (`awesome-galileo` 브랜치 `tools/ledger.mjs`) | 해시 사슬 JSONL 사건 로그, 정준 직렬화, 영구 결번 카운터, 근거 수준(curated/abstracted/computed/predicted/asserted), `status` 저장 금지(계산), 거부 말뭉치 47개와 바닥값 래칫, 사전등록, 판정자/실행자 분리, 생성 문서 | `premises`가 평평한 목록(AND)뿐이다. 전제별 **역할·범위**가 없고 **대체 경로(OR)**가 없다 |
| **make-bio-database 사법부** (`judicial/`) | 인정 = (기록, 용도) 쌍, 승인 도장이 축 조건을 넘지 못함, 철회의 시간순 반영, 주장 상태(contested/refuted/supported_elsewhere…) | `weakest()`가 AND만 지원한다. I축(독립 단위)이 없어서 `standard` 용도가 막혀 있다. 범위가 종(species) 하나뿐이다 |
| **SCHEMA_DATA 카드** | SCH-0017 해시 사슬, SCH-0034 상태 계산, SCH-0101 근거 수준, MOD-06 측정·근거, MOD-09 예측 판정 | (이 세션은 접근할 수 없다. 설계 참조용) |

**결정 제안:** M0 커널의 원장 형식과 검사기 구조를 그대로 가져오고(포크), 그 위에 정당화 층을 더한다. → [DECISIONS D3](DECISIONS.md)

## 4. 데이터 모델

원본은 사건 로그 하나뿐이다(`log.jsonl`, 추가 전용, 해시 사슬). 그 밖의 상태는 전부 계산해서 얻는다.

### 4.1 개체

| 개체 | ID 모양 | 핵심 칸 | 출처 |
|---|---|---|---|
| **관측 OBS** | `OBS-####` | `kind`: measured / simulated / hypothetical, `raw` 또는 `derived_from`, `origin`{group, dataset, instrument, lot, method_class}, `unit`, `uncertainty`(모르면 `null`), `at` | theory 12·20, BR01-02, B observation.schema |
| **주장 CLM** | `CLM-####` | `text`(한 명제), `type`: empirical / hypothesis / approximation / decision, `scope`{matrix, species, range, method, conditions}, `falsifier` | M0 커널 claim, theory 42 §4 |
| **지지 경로 SUP** | `SUP-####` | `target`: CLM, `bundle`: [{premise: CLM 또는 OBS, role}], `link`{kind: deductive / statistical / measurement / causal, criterion}, `scope` | **theory 42 §5, 47 §4.2 (새로 만드는 부분)** |
| **적격 판정 ELG** | 사건 | `premise`, `claim`, `role`, `scope`, `verdict`: eligible / ineligible / unverified / out_of_scope / approximation_ok, `criterion`, `by`, `why` | theory 42 §4, 46 §5 `Eligible(...)` |
| **철회·수정** | 사건 | `target`, `why`(필수), `revises`(대상 seq) | M0 커널 `claim.retire`·`revise` |

### 4.2 역할 (theory 42 §3)

| 역할 | 뜻 | 사실 주장을 지지할 수 있나 |
|---|---|---|
| `input` | 계산 입력 | 아니오 (조건부 예측만 만든다) |
| `hypothesis` | 시험할 가설 | 아니오 |
| `justifying` | 정당화 전제 | 예, 단 해당 범위에서 적격일 때만 |
| `decision` | 결정 조건 | 정당화와 별개 축이다 |

### 4.3 계산 (저장하지 않는다)

**`support(Q, asof)`**: Q의 지지 경로 중 하나라도 아래 네 조건을 모두 만족하면 Q는 지지된다.
1. 묶음 안의 모든 전제가 `justifying` 역할이고, `asof` 시점에 Q의 범위에서 `eligible` 또는 `approximation_ok`다.
2. 링크(`link`)가 적격이다.
3. 묶음이 비어 있지 않다.
4. `simulated`·`hypothetical` 관측이 measured 증거 자리에 들어가 있지 않다.

결과로 나오는 상태는 `supported`, `held`(보류), `unsupported`, `contested` 중 하나다.

**`independent(SUP_a, SUP_b)`**: 두 경로의 관측 원천(`origin.group`, `origin.dataset`, `derived_from`의 닫힘)이 겹치지 않을 때만 참이다.
- 독립 원천의 수는 **구간**으로 낸다. M0 커널 PROP 층의 방식과 같다(min = 아는 집단 수, max = 아는 집단 수 + 모르는 출처 수).

**`impact(event)`**: 철회·수정 사건 하나가 들어오면 다음 세 목록을 낸다.
- 상태가 바뀌는 주장 목록
- 막힌 경로 목록
- **살아남은 대체 경로** 목록

이것이 첫 제품의 핵심 출력이다.

**`ceiling(Q)`**: 주장 상한. Q가 지금 근거로 올라갈 수 있는 최대 수준이다(예: ELISA C0–C7 사다리 중 어디까지인가).

**`asof` 보기**: 과거 시점의 판단과 현재의 판단을 둘 다 재현한다. 원본 사건은 지우지 않는다.

## 5. 불변식 = 첫 시험 세트

출처는 theory 47 §4.1·§4.2와 M0 커널 거부 규칙이다. 각 항목을 **거부 사례 또는 기대 상태 사례(fixture)**로 만든다. 규칙을 더하면 그 규칙에 걸려야 할 사례도 함께 더한다(M0 규칙).

| ID | 불변식 | 출처 |
|---|---|---|
| I01 | 관측 결과가 예측과 맞든 틀리든, 그 방향만으로 적격 판정이 바뀌지 않는다 | 47 §4.1 A–D |
| I02 | 부적격 전제가 든 경로는 결과가 맞아도 지지하지 못한다. 결과 기록은 남는다 | 47 §4.1 B |
| I03 | 미확인 전제는 탐색·계산에만 쓰이고, 사실 주장은 `held`로 둔다 | 47 §4.1 E |
| I04 | 근사는 범위 안에서만 쓰이고 사실로 승격되지 않는다 | 47 §4.1 F |
| I05 | P1을 철회하면 경로 A가 막히고, 독립적이고 충분한 경로 B가 있으면 Q는 유지된다 | 47 §4.2 |
| I06 | P1에서 파생된 관측을 P3로 넣은 경로는 독립 대안으로 세지 않는다 | 47 §4.2 |
| I07 | 다른 종·배치·기기에서 온 근거는 자동으로 이전되지 않는다 | 47 §4.2 |
| I08 | 전제가 적격이어도 링크가 부적격이면 지지하지 못한다 | 47 §4.2 |
| I09 | 빈 묶음은 경험적 주장을 지지하지 못한다 | 47 §4.2, B `weakest([])` |
| I10 | 철회한 뒤에도 과거 시점 보기가 당시 판단을 재현한다 | 47 §4.2 |
| I11 | simulated 관측은 measured 증거 자리에 들어가지 못한다 | B judicial.js L529, theory 42 §3 |
| I12 | 실행자 출력에 판정이 들어 있으면 거부한다 | M0 거부 사례 43 |
| I13 | M0 거부 규칙 47개를 그대로 유지한다 (해시 사슬, 정준성, 결번 등) | M0 `fixtures/rejections/` |

**기준선 기록:** 같은 사례를 make-bio-database의 `acceptance.js`/`claims.js`에도 넣어서 결과를 적는다. I05에서는 B가 대체 경로를 보존하지 못할 것으로 예상한다(AND만 있으므로). 이 결과가 theory 47이 계획한 PA-T02의 **첫 실행 결과**가 된다.

## 6. 인터페이스 (K0 범위)

- **언어:** Node, 외부 의존성 0. M0 커널, make-bio-database와 같은 결정이다.
- **CLI:** `apply`(사건 추가), `check`(검사기 + 거부 말뭉치), `status <CLM>`, `impact <event>`, `asof <time>`, `report`(생성 문서).
- **생성 문서:**
  - 주장 상한 보고서
  - **변경 영향 보고서**: "로트 X 철회 → 결론 3개 재검토 필요, 1개는 독립 경로로 유지"
- 웹 UI, API, DB는 K0 범위가 아니다. 고객 검증이 끝난 뒤에 붙인다.

## 7. 첫 데모 사례: ELISA 밸리데이션의 변경 영향

theory 40과 24를 바탕으로 **합성 데이터로 만든 사례**다. 합성이라는 것을 데모 안에 명시한다.

1. 결론 Q1–Q4: 정량 범위, 정밀도, 특이성, "처리군에서 IL-6이 증가했다"
2. 근거: 검량 곡선 런 3개, QC 시료, 기준물질 로트 L1, 직교 측정(예: LC-MS) 1개
3. 사건: **기준물질 로트 L1 회수**
4. 출력:
   - 재검토할 결론 목록
   - 직교 측정 경로로 유지되는 결론
   - 같은 L1에서 파생돼서 독립 대안이 될 수 없는 경로
   - 과거 시점 보기

이 데모를 고객 인터뷰의 2차 미팅에서 보여 준다. 목적은 문제-해결 적합성을 확인하는 것이다.

## 8. K0 완료 조건

- [ ] 불변식 I01–I13의 사례가 전부 통과한다. 사례마다 실제로 그 규칙에 걸리는지 확인한다.
- [ ] make-bio-database 기준선 결과를 기록한다.
- [ ] ELISA 데모가 영향 보고서를 생성한다.
- [ ] 위 사항을 `docs/`가 아니라 **실행 결과**(테스트 출력, 생성 보고서)로 보인다.

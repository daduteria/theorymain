# WP2 · 관측·증거 층

단계 P1 · 주체 Claude · 추정 3–4일 · 선행: WP1

## 목적
정당화(WP3)가 판단할 재료를 기록한다. 관측이 **어디서 왔는지**(원천), **무엇에서 나왔는지**(파생), **실측인지 계산인지**를 칸으로 강제한다. 그리고 원천 닫힘 `foundation()`을 계산한다. 원천 닫힘이 "토대 공유" 판별(I06)의 바탕이다.

## 입력
- theory 48 D01–D07 (정보 대상, 명제, 증거, 맥락)
- theory 12·20 (관측 연산, 원값/파생, 불확도)
- theory 07 (증거 스키마)
- business BR01-02 (입력 정보 다축 분류)
- make-bio-database `schemas/obs/observation.schema.json`
- M0 PROP 층의 독립 집단 구간 계산

## 범위

**한다:** 다음 사건 종류를 추가한다.

| 사건 | 필수 칸 |
|---|---|
| `obs.add` | `id`, `kind`(measured / simulated / hypothetical), `raw` 또는 `derived_from`, `origin`{group, dataset, instrument, lot, sample, method_class}, `unit`, `uncertainty` |
| `obs.revise` | `id`, `revises`, `why` |
| `obs.retract` | `id`, `why` |
| `claim.add` | `id`, `text`, `type`(empirical / hypothesis / approximation / decision / formal), `layer`(판독값 / 관찰 / 효과 / 기전, 원문 6-3), `context`{대상, 종, 매트릭스, 기기, 방법, 시간, 조건, 관심량, 용도}. 선택: `ladder`, `rank` |
| `claim.revise`, `claim.retire` | M0와 같다 |
| `evid.add` | `obs`, `claim`, `stance`(supports / contradicts), `why` |

- 모르는 칸은 비우지 않고 `null`로 적는다 (SCH-0102).
- 계산:
  - `foundation(x)`: `derived_from`을 끝까지 따라가 `origin`을 모은 집합
  - `independentSources(set)`: 독립 원천 수를 구간 [min, max]로 낸다

**안 한다:** 단위 변환, 측정 불확도 전파(→ X01·X02), 실제 데이터 불러오기(→ X05).

## 규칙과 거부 사례 (규칙 하나에 사례 하나 이상)

| 규칙 | 거부 사례 |
|---|---|
| `derived_from`이 없는 ID를 가리킨다 | 존재하지 않는 관측에서 파생 |
| 파생 순환 | A ← B ← A |
| `origin`의 칸이 빠졌다 (`null`과 누락은 다르다) | lot 칸 자체가 없음 |
| `kind`가 어휘 밖이다 | `kind: "estimated"` |
| 철회에 이유가 없다 | `obs.retract` without `why` |
| 경험적 주장에 `context`가 없다 | `claim.add type=empirical` without context |
| `layer`가 어휘 밖이다 | `layer: "해석"` |

## 산출물
- `engine/ledger.mjs`: 위 사건 종류와 규칙
- `engine/fixtures/rejections/`: 거부 사례 6개 이상
- `engine/fixtures/expect/foundation-*.json`: 원천 닫힘 기대값 사례
  - 원자료 하나에서 파생 둘
  - 같은 로트에서 다른 시료
  - 원천 미상 1건이 섞인 경우의 구간
- `engine/SCHEMA.md` 갱신

## 완료 조건
- 거부 사례 전부 통과 (WP1의 21개 포함).
- `foundation` 기대값 사례 전부 통과.
- 원천 미상이 섞이면 독립 원천 수가 점이 아니라 구간으로 나온다.

## 위험
| 위험 | 대응 |
|---|---|
| `origin` 칸을 너무 많이 두면 기록 부담이 커진다 | 칸은 6개로 고정하고 `null`을 허용한다. 실제 사례(WP8)에서 늘리거나 줄인다 |
| `context` 칸이 이론처럼 끝없이 늘어난다 | 48 D07의 항목만 둔다. 새 칸은 실제 사례가 요구할 때만 |

## 진행 (2026-12-20, 단계 B)
- [x] 사건 `obs.add/revise/retract`, `claim.*`(유형·층·맥락 9칸), `evid.add` → `engine/ledger.mjs`, 관측 계약 `engine/contracts/obs.mjs`
- [x] 위 표의 거부 사례 7개 → 고정물 53·58·59·64·65·50·51·78 (규칙 40–43·20). 단계 B 지시로 더한 것: 근거 지위 네 갈래(규칙 41·44·45·46), 연결 키(단위·버전·적용 범위·출처, 규칙 42), 근거 연결(규칙 48)
- [x] `foundation` 기대값: 원자료 하나 → 파생 둘(x5), 같은 로트 다른 시료(x6), 원천 미상 구간(x3), 파생 닫힘(x1), 같은 데이터셋(x2)
- [x] `engine/SCHEMA.md`
- 바뀐 점: 표의 `raw`는 `value`로 이름을 바꿨고, 모든 관측에 `quantity`·`conditions`·`version`·`scope`·`source` 키를 더했다(사용자 지시 5). 결과: [STAGE_B_REPORT](../reviews/STAGE_B_REPORT.md)

## 결정
없음.

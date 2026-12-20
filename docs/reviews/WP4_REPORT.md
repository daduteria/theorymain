# WP4 보고서 — 판정 보고서 · 변경 영향 · 과거 시점

2026-12-20 · 브랜치 `claude/determined-einstein-okvcgt` · 선행: [WP3 보고서](WP3_REPORT.md) · 범위: [plan/WP4_IMPACT.md](../plan/WP4_IMPACT.md)

증거 등급: C(코드 확인) / D(문서) / T(테스트 정의, 미실행) / R(실행 확인) / U(미확인).

## 1. 한 줄 요약

WP3의 계산 결과를 사람이 읽는 판정 보고서로 낼 수 있게 됐다. 사건 하나가 무엇을 바꾸는지 보이는 영향 보고서와, 지난 시점의 상태를 다시 내는 과거 보기도 더했다. WP4 계획의 사례 8개를 고정물 13개로 넣었다. 시험 239/239, 규칙 31/31, 계산 규칙 33/33, 검사 자리 156/159(98.1%)가 통과했다(R). 샘플 보고서 3장은 합성 사건으로 만들었다(§4). 실제 사례의 보고서는 아직 없다.

## 2. 무엇을 만들었나

| 파일 | 내용 |
|---|---|
| `engine/report.mjs` (새 파일) | `cutOf`(시점 해석), `snapshot`(모든 명제 상태), `impact`(직전·직후 차이), `judgmentReport`, `impactReport`, 고정 한계 문장 |
| `engine/ledger.mjs` | CLI `asof <last\|last-N\|seq\|ISO 시각>`, `impact <seq\|last\|ops.json>`(ops.json은 덧붙이지 않는 미리보기이고, 규칙을 어기면 거부), `report <CLM> [--asof] [--out] [--synthetic]` |
| `engine/justify.mjs` | 원천 철회: 전제 관측의 `derived_from` 위쪽에 철회된 원천이 있으면 그 전제는 아니오(I06). 형식이 깨진 경로는 계산에서 빼는 수정(WP3 결함) |
| `engine/samples/` | 샘플 사건 파일 2개(`gen.mjs`가 생성), `make_samples.mjs`(`--check` 하면 다시 만들어 바이트 대조) |
| `docs/generated/samples/` | 판정 보고서 2장, 영향 보고서 1장 (합성) |
| `engine/test.mjs` | 4) 미리보기 전후 원장 파일 4개 바이트 대조 + 규칙을 어기는 미리보기 거부. 5) 샘플 결정론 대조 |
| `engine/verify/mutate_checker.mjs` | `report.mjs` 계산 규칙 9개, 원천 철회 규칙 1개 추가. 사본에 샘플도 복사(§5) |

## 3. 사례 (plan의 8개 → 고정물 13개, 모두 통과 R)

| plan 사례 | 고정물 | 결과 |
|---|---|---|
| I13 철회 후 과거 보기 | impact-1a, 1b, 1c | 철회 전 `범위 있는 지지` / 현재 `지지 없음` / 원자료는 철회 표시만 남는다 |
| 철회 → 독립 경로 유지 | impact-2a, 2b | 요약 재검토 0 · 유지 1 · 독립 대안 없음 0 / 남은 경로 PTH-9002 |
| (추가) 과잉 전파 없음 | impact-2c | 경로 하나만 막히고 상태가 그대로면 하위 주장 목록이 비어 있다 |
| 철회 → 토대 공유 | impact-3a, 3b | 원천 로트 회수 → 독립 대안 없음 CLM-9001 / 함께 무너진 쌍 PTH-9001·PTH-9002 |
| 하위 전파 | impact-4 | Q가 보류로 바뀌면 하위 주장 CLM-9002 |
| 무관한 사건 | impact-5 | 요약 0·0·0 |
| 사다리 상한 | impact-6 | 맨 위 경로 링크가 미해결이 되면 상한 기전 → 효과 (C0–C7 대신 결론 층으로) |
| 새 대안 추가 | impact-7 | 보류로 바뀐 이유에 대안 ALT-9001이 나온다 |
| 넘김 전파 | impact-8 | 넘김 표시 CLM-9001, CLM-9002 |

## 4. 샘플 보고서 (합성 데이터)

- [JUDGMENT-enzyme-CLM-9002.md](../generated/samples/JUDGMENT-enzyme-CLM-9002.md): 원문 5-1 효소 사례. 첫 줄 "지지 층 관찰 · 막힌 층 기전 · 남은 대안 3 · 넘김 0". 대안 3개(반응물과 반응, 응집, 산화)와 각 대안을 푸는 조건, 검토 순서가 나온다.
- [IMPACT-lot-recall-last.md](../generated/samples/IMPACT-lot-recall-last.md): 원천 관측(로트 L1)을 철회한 사례. "재검토 1건 · 유지 0건 · 독립 대안 없음 1건". 두 경로가 같은 원천 때문에 함께 무너졌다고 나온다.
- [JUDGMENT-lot-recall-CLM-9001.md](../generated/samples/JUDGMENT-lot-recall-CLM-9001.md): 같은 사례의 철회 뒤 판정 보고서.

사건 텍스트의 "고정물 — …"는 시험 고정물에서 온 문구다. 보고서 첫 줄에 합성 데이터라고 표시한다. 데모용 문구는 WP6에서 다듬는다.

## 5. 실행 결과 (2026-12-20, R)

로그: [wp4_logs/](wp4_logs/)

| 검사 | 결과 |
|---|---|
| `node engine/test.mjs` | **239/239** · 거부 170(M0 이식 21) · 수용 8 · 기대 58 · 미리보기 무변경 1 · 샘플 결정론 1 |
| `mutate_checker` 규칙 모드 | **31/31** |
| `mutate_checker --semantics` | **33/33** (WP3 23 + 원천 철회 1 + WP4 9) |
| `mutate_checker --sites` | **156/159 (98.1%)**. 남은 3곳은 단계 B 때부터 같은 자리 |
| `make_samples.mjs --check` | 샘플 일치 |
| `ledger.mjs check` | error 0 · warn 3 (참조 사본 미대조 U) |

**검사 도구 오류 1건 (정정):** 처음 돌린 변형 검사에서는 31/31, 33/33, 159/159가 나왔지만 무효였다. 검사기가 엔진 사본에 `docs/generated/samples`를 복사하지 않았다. 그래서 어떤 변형을 넣든 샘플 대조가 실패해 "잡혔다"로 셌다. 검사기를 고친 뒤 다시 돌린 위 숫자가 유효하다. 변형을 넣지 않은 사본이 239/239를 통과하는 것도 확인했다(대조군). 지금 로그에서 "샘플 불일치"는 실제 고정물 실패와 함께만 나온다.

## 6. 남은 결함과 한계

| # | 내용 | 등급 | 다음 |
|---|---|---|---|
| 1 | 실제 사례 보고서 없음. 실제 원장에 경로가 0개다 | R(부재) | WP6 데모, WP8 PoC |
| 2 | 보고서를 고정 생성물(`docs/generated/JUDGMENT-<CLM>.md`)로 두지 않고 `--out`으로 만든다. 그래서 원장과 보고서의 최신 상태를 규칙 18이 지키지 않는다(샘플만 시험이 대조) | C | 실제 사례가 들어오면 생성물 목록에 넣을지 결정 |
| 3 | 영향은 사건 하나(또는 미리보기 묶음 하나) 단위다. 구간(seq a..b)의 누적 영향은 없다 | C | 필요할 때 |
| 4 | "사다리 상한"을 C0–C7 대신 결론 층 4개로 시험했다. `ladder` 칸이 없다 | D | D5 설계서를 받으면 |
| 5 | WP3 남은 결함(undercut 순환 수렴, 관측 조건 맥락 대조, 명제 `premises` 중복)은 그대로 | C | WP3 보고서 §6 |
| 6 | 영향 보고서의 "원장 밖 의존"은 고정 문장으로만 밝힌다. 놓친 의존을 센 적은 없다 | — | WP8에서 실제 사례로 센다 |

## 7. 재현

```
node engine/test.mjs
node engine/samples/make_samples.mjs --check
node engine/verify/mutate_checker.mjs && node engine/verify/mutate_checker.mjs --semantics && node engine/verify/mutate_checker.mjs --sites
node engine/ledger.mjs impact engine/samples/lot-recall.ops.json   # 미리보기 (원장 불변)
```

# WP3 · 정당화 + 대안 판별 → 층별 상한 (핵심)

단계 P1 · 주체 Claude · 추정 2–2.5주 · 선행: WP2

**v0.3 (D8 결정):** 이 파트가 K0 본체다. 정당화 경로에 더해 대안(ALT), 판별(DISC), 보류 넘기기(OVR), 결론 층을 넣고, 층별 상한 `ceiling`을 WP4에서 이리로 옮겼다. 정정안 R1–R3.

## 목적
원문 7-1의 첫 제품을 계산할 수 있게 만든다. 주장 Q에 대해
1. **어떤 전제가 어떤 역할로, 어떤 링크를 거쳐 Q를 지지하는지** 기록한다 (theory 42·48·49).
2. 층 사이 링크마다 **그 추론을 흉내 낼 수 있는 대안**과 **그것을 가르는 대조군**을 기록한다 (원문 5-2·6-3).
3. Q가 판독값 → 관찰 → 효과 → 기전 중 **어느 층까지 지지되는지**(상한)와, 위층을 막은 대안을 낸다.

핵심 규범 두 개:
- 자격 (42): 결과가 맞았는지 틀렸는지는 전제의 자격을 정하지 않는다.
- 배제 (원문 5-2): 대안을 떠올린 것은 배제가 아니다. 배제하려면 둘을 가를 대조군이 있어야 한다.

## 입력
- theory 42 §3–5 (역할 4종, 상태 6종, 결과 × 자격 표)
- theory 48 §4–6 (역할 9종, 적격성 5값과 판단 기준 7개, 판단 축 4개)
- theory 49 §1–4·§7 (경로 j=(P_set,L,C,G,S), 결합 6종, rebut/undercut, 빈 집합·순환·전이 오류)
- theory 47 §4.1·§4.2 (최소 시험 세트)
- theory 40 (공통오차 상쇄와 그 반례 조건), 51 §1 (C0–C7 사다리)
- 원문 사업계획서 5-1–5-3, 6-3, 7-1 (`sources/business_plan_original/`)
- make-bio-database `judicial/obs_compare.js` (판별: 예측 차이 대 측정 오차, `INDISTINGUISHABLE`), 고정 커밋 `fb53c5f`
- [CORE_ENGINE](../CORE_ENGINE.md) 5–6절 (특히 5.4 "대안과 상한", 5.5 검토 우선순위)

## 범위

**한다:** 다음 사건 종류를 추가한다.

| 사건 | 필수 칸 |
|---|---|
| `path.add` | `id`, `target`(CLM), `premises`: [{ref: CLM 또는 OBS, role}], `link`{kind, warrant}, `joint`, `sufficiency`, `context` |
| `assess.add` | `subject`(premise@path / link@path / joint@path / sufficiency@path), `value`, `criterion`, `by`, `why`, `asof` |
| `defeat.add` | `kind`(rebut / undercut), `target`(CLM 또는 path의 link), `via`(path) |
| `path.retire` | `id`, `why` |
| `alt.add` | `id`, `target`(link@path), `text`, `mimic`{value: 예/아니오/보류, why}, `shared`{value, why}, `source`(사람/목록 카드/X03) |
| `disc.add` | `alt`, `controls`: [OBS 또는 설계 참조] (비면 거부), `result`(가름/가를 수 없음/보류), `criterion`, `by`, `why`, 선택: `numbers`{예측 차이, 측정 오차} |
| `override.add` | `target`(CLM), `by`, `why`, `asof` |

- `claim.add`에 `layer`(판독값/관찰/효과/기전)와 선택 칸 `ladder`·`rank`를 더한다 (WP2 사건 확장).
- 판별: `numbers`가 있으면 `obs_compare` 방식(예측 차이가 측정 오차보다 큰가)으로 `result`를 계산해 사람 판정과 대조한다. 가져오는 방식은 D3에 따른다(① 이식 또는 ④ 부품 호출). `numbers`가 없으면 사람 판정만 받는다.
- 계산 `ceiling(Q, asof)`: 링크가 모두 풀린 가장 높은 층. 위층마다 막은 대안과 빠진 대조군을 이유로 낸다.
- 계산 `review_queue(Q)`: 검토 목록. `mimic=예`인 대안·전제를 앞에, 틀리면 결과를 망가뜨리는 전제를 뒤에 둔다(원문 5-3). 순서만 바꾸고 판정에는 영향이 없다.
- 공통 오류 넘김(`shared=예`)은 상쇄 조건(theory 40)이 `assess`로 판정돼 있을 때만 성립한다.

- 역할 9종: 정의·수학 / 실험 배경 사실 / 관측·추정 / 기전 / 모형·근사 / 통계적 가정 / 인과 식별 / 가상·반사실 / 결정 기준.
- 계산 `support(Q, asof)`는 판단 축 4개를 따로 낸다.
  - 미확인은 **보류**로 전파한다. 3값 논리: 예 / 아니오 / 보류. 경로 안은 AND, 경로 사이는 OR.
  - 보류와 부적격은 서로 다른 값이다.
- 계산 `independent(path_a, path_b, defect)`: WP2의 `foundation()`이 겹치면 독립이 아니다.

**안 한다**
- 확률적 지지 강도 계산 (49 §5 → X02)
- 적격성 자동 판정. `assess`는 사람이 쓰고, 엔진은 그 판정을 조합할 뿐이다.
- 대안 자동 생성 (원문 6-4 → X03). K0의 대안은 사람이 적거나, 문헌·사례로 확인한 목록 카드에서 온다(원문 8-2④).
- 권한 검증 (→ X10)

## 불변식 사례
구조 오류는 **거부 사례**로, 의미 규칙은 **기대 상태 사례**로 만든다.

| 불변식 | 형태 | 사례 |
|---|---|---|
| I01 결과 방향 ≠ 적격성 | 기대 | 47 §4.1 A–D 네 칸 |
| I02 부적격 전제 경로는 지지 못함, 기록은 남음 | 기대 | 47 §4.1 B |
| I03 미확인은 보류로 전파 | 기대 | 47 §4.1 E |
| I04 근사는 범위 안에서만 | 기대 | 47 §4.1 F, 42 §4 마찰 예 |
| I05 독립 대체 경로가 Q를 유지 | 기대 | 47 §4.2 P1 철회 |
| I06 토대 공유 경로는 독립 대안이 아님 | 기대 | 같은 로트 L1을 쓴 두 경로 |
| I07 맥락 이전 차단 | 기대 | 농도 근거 → 분비량 주장 (50 §3) |
| I08 링크가 부적격이면 지지 못함 | 기대 | 49 §4.1 검량 적합 → 인과 |
| I09 빈 전제 묶음 금지 (경험적 주장) | **거부** | `path.add premises: []` |
| I10 근거 없는 순환 지지 | 기대 | P→Q, Q→P만 있음 |
| I11 적격성 비전이 | 기대 | P→Q 적격, Q→R 적격, P→R 경로 없음 |
| I12 복사·파생본 이중 계산 금지 | 기대 | 같은 원자료 두 처리 |
| I14 가상 역할은 measured 근거 자리 불가 | **거부** | role=가상·반사실이 정당화 전제 자리에 |
| I15 undercut은 링크만, rebut은 심사 후 | 기대 | 49 §3 |
| I17 남은 대안이 상한을 막는다 | 기대 | 매트릭스 대안 + 스파이크 회수 대조군 있음/없음 두 사례 |
| I18 대조군 없는 "가름" 판별 | **거부** | `disc.add result=가름 controls: []` |
| I19 공통 오류 넘김의 조건 | 기대 + **거부** | 상쇄 조건 판정 없이 `shared=예` → 보류 (기대). `shared`에 `why` 없음 → 거부 |
| I20 보류 넘기기 기록 | 기대 + **거부** | `override.add`에 `by` 또는 `why` 없음 → 거부. 넘긴 C5에 기댄 하위 결론에 표시 전파 (기대) |
| 원문 5-3 검토 순서 | 기대 | 대안 3개 중 `mimic=예`인 것이 `review_queue` 앞에 온다 |
| 원문 사례 3개 | 기대 | CORE_ENGINE 9.2절: 효소 50% 감소, NADH 겉보기 값, 시뮬레이터 농도 오류 |
| – | **거부** | `assess`에 `criterion` 또는 `why`가 없음 |
| – | **거부** | 모르는 역할, 모르는 링크 종류 |

I13(과거 보기)는 WP4, I16(이식한 M0 규칙 유지)은 WP1에서 다룬다.

## 산출물
- `engine/ledger.mjs`: `path`/`assess`/`defeat`/`alt`/`disc`/`override` 사건, `support()`, `independent()`, `ceiling()`, `review_queue()`
- `engine/fixtures/expect/I01…I20-*.json`, `engine/fixtures/expect/origcase-*.json`, `engine/fixtures/rejections/` 추가분
- `engine/SCHEMA.md` 갱신
- `node engine/ledger.mjs status <CLM>`: 판단 축 4개와 지지 경로를 출력한다
- `node engine/ledger.mjs ceiling <CLM>`, `review <CLM>`: 상한과 막은 대안, 검토 순서를 출력한다

## 완료 조건
- I01–I12, I14, I15, I17–I20 사례와 원문 사례 3개 전부 통과.
- 각 규칙에 대해 **그 규칙을 끄면 해당 사례가 실패한다**는 것을 확인한다. M0의 "무는지 확인" 방식이다.
- 관문 G1의 기술 쪽 조건 충족.

## 위험
| 위험 | 대응 |
|---|---|
| 과잉 모델링: 이론의 모든 구분을 칸으로 만들려 한다 | 불변식 사례가 요구하는 칸만 만든다. 사례 없는 칸은 만들지 않는다 |
| 3값 논리에서 보류가 너무 많이 퍼져 쓸모가 없어진다 | 보류마다 **어느 판정이 비어서인지** 이유를 출력한다. 비율은 WP5에서 잰다 |
| `joint`·`sufficiency`를 사람이 매번 판정하기 어렵다 | K0에서는 `assess`가 없으면 보류로 둔다. 실제 사례에서 기본값 정책을 정한다 |
| 대안 목록이 끝없이 늘어 원문 5-3이 경고한 "아무도 못 쓰는 도구"가 된다 | 검토 순서로 앞쪽만 보게 한다. 대안은 층 사이 링크에만 붙인다. 목록 카드에는 문헌·사례로 확인한 항목만 넣는다 |

## 결정
- D3(커널 출발점)에 따라 `obs_compare`를 이식할지 부품으로 부를지 정해진다.
- 적격성 판정자 권한 모델은 X10에서 정한다.

## 진행 (2026-12-20)
- [x] 사건 `path.add`·`path.retire`·`assess.add`·`defeat.add`·`alt.add`·`disc.add`·`override.add` → `engine/justify.mjs`, `engine/ledger.mjs`
- [x] 계산 `support`(판단 축: 전제 증거·역할 적격성·링크 타당성·현재 지지), `ceiling`, `review_queue`, `independent`. CLI `status`·`ceiling`·`review`·`independent`
- [x] I01–I12, I14, I15, I17–I20 사례와 원문 사례 3개 → `engine/fixtures/expect/`, `rejections/150–184`
- [x] 규칙을 끄면 사례가 실패하는지: 규칙 50–57 전부, 계산 규칙 23개 전부 (`mutate_checker`, `--semantics`)
- [x] `engine/SCHEMA.md`
- [ ] 관문 G1 기술 쪽 조건: 고정물 위에서는 충족했다. 실제 사례에 사람이 판정한 기록은 없다. 사업 쪽 조건(인터뷰)은 별도
- 만들지 않은 것: `ladder`·`rank`(사례 없음), `asof`(WP4). 판별 수치는 `obs_compare`를 부르지 않고 같은 식을 다시 썼다. 결과: [WP3_REPORT](../reviews/WP3_REPORT.md)


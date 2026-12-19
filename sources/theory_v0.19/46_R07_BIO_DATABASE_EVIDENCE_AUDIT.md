# R07-B — make-bio-database에서 발견한 인정·주장·철회 원리 v0.1

- 관리 ID: AT-R07-B | 2026-12-19 KST
- 기준: [B 고정 커밋](https://github.com/Duckiteat/make-bio-database/tree/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d)
- 핵심: [42 정정](42_PREMISE_ELIGIBILITY_AND_JUSTIFICATION_AMENDMENT.md)의 일부가 기존 사법부의 용도별 인정과 주장별 근거 상태 계산에서 실제 코드로 확인된다. 이것이 일반적인 주장별 정당화 계약, 과학적 정당성 또는 실제 성능을 완성했다는 뜻은 아니다.
- 증거 분류 [43](43_R07_LEGACY_ASSET_AUDIT_AND_THEORY_MAP.md). 코드·실행·데이터 검증은 하지 않았다.

## 1. 실제 기록 구조

| 소스 | C/D 위상 | AITIA 연결 |
|---|---|---|
| [SCHEMA.md L20–31](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/SCHEMA.md#L20-L31) | D: 지식(D)과 실행(S) 층 구별 | 지식 구조 ≠ 활성 상태 ≠ 가상 가정 |
| [SCHEMA.md L172–218](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/SCHEMA.md#L172-L218) | D: 묶음과 전이, 해상도 한계 | 기전 모델/반응 규칙, 연결 계약 |
| [SCHEMA.md L239–255](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/SCHEMA.md#L239-L255) | D: 가상 시나리오 명시 | 틀린/미검증 가설을 조건부 계산에 사용 가능 |
| [SCHEMA.md L365–385](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/SCHEMA.md#L365-L385), [observation.schema.json](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/schemas/obs/observation.schema.json) | D: 관찰 기록과 실제 측정의 조건, 가상 관찰 제한 | 원자료와 계산값/모의데이터 지위 구별 |
| [SCHEMA.md L461–522](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/SCHEMA.md#L461-L522), [L569–642](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/SCHEMA.md#L569-L642) | D: 다축 등급·용도별 인정·값/가정·파생값·주장 | 07·12·20·39·42 관측/주장/증거 관계 |
| [judicial.js L529](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/judicial/judicial.js#L529) C | 가상 종류의 관찰을 막는 분기 | 계산 또는 가상 신호가 사실 증거로 자동 승격되지 않아야 함 |
| [reliability.js L286~](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/judicial/reliability.js#L286-L294) C | 실행 입력 상수의 출처/용도·등급 관문 명시, 사법부와 엔진 책임 구별 | 실행 가능≠실측 인정; 단위·맥락/오차·모델의 적용 검증 필요 |

B의 README L100은 FV/DEVS 및 SSA 등 결합 실행 시험을 소개한다. [README](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/README.md#L100)의 참조 경로 engine/devs_scheduler.js 및 engine/fv_solver.js는 해당 커밋으로 파일 조회할 때 404였다. 위치 변경 여부·구현 자체의 부재·대체 코드·실행 결과는 미확인이다. README의 설명 및 [설계문서](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/docs/design/hybrid-multiscale-engine.md)와 [limitations.md](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/limitations.md)는 설계/자가 기록 지위에 둔다. M05 시뮬레이터 전반을 구현/검증 완료했다고 볼 수 없다.

## 2. 중요한 기존 이론: 인정은 기록의 고유 속성이 아니다

[acceptance.js L1–7](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/judicial/acceptance.js#L1-L7)에서는 인정의 대상을 기록과 용도의 순서쌍으로 정의한다. 축 S·D·T, 관계 조건, 용도에 따른 승인 필요성으로 계산한다. [reliability.js L244–282](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/judicial/reliability.js#L244-L282)의 실제 USES/accept 함수에서 조건 분기를 확인했다.

| 용도 | 코드의 핵심 요구(정책이며 과학 법칙 아님) |
|---|---|
| describe | S≥2, D≥2, 정의된 T_ALL |
| compare | S≥3, D≥2, T_ALL |
| estimate | S≥3, D≥3, T_OK 또는 높은 출처/추론 값 조건부 사례; 종 조건 |
| evidence | S≥3, D≥2, T_OK, 출처 확인·종·추정 불사용·관측 기록·승인 |
| standard | S≥4, D≥4, T match, 종·출처·승인과 독립 단위 요구. I축 미구현 사유를 내므로 현 분기에서는 이 요건 때문에 차단됨 |

결과 상태는 accepted, conditional, needs_approval, review, rejected. 같은 관측 기록이 서술이나 비교에는 쓰이고 검증 근거에는 못 쓰일 수 있다. 승인 도장이 있어도 현재 여건이 저하되면 review 상태가 된다. 승인만으로 기준 미달을 극복하지 못한다. 예상 결과에 일치했다는 정보만 즉시 적격으로 바꾸는 함수와는 다르다.

이 정책을 AITIA의 일반 통계 기준으로 그대로 채택하려는 것이 아니다. S/D/T 등급과 T 조건은 이 DB가 채택한 규칙이다. AITIA는 방법별 측정 타당성, 정확도, 오차, 독립성, 적용 범위, 추론의 충분성을 19–42의 별개 계약으로 검토한다.

## 3. 인정·승인·철회의 실질적 경계

- [estimatedObservations L26–34](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/judicial/acceptance.js#L26-L34)는 estimation으로 표시된 관측 및 속도 상수/정의항 from에 나타난 관측을 수집한다. 다른 변환·가설 선택·모델 튜닝·파생 ID 또는 같은 표본의 중복 노출 전부를 추적한다는 근거는 없다. 독립성은 단순 ID 차이가 아니다.
- [verifyAcceptStamp L46–79](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/judicial/acceptance.js#L46-L79)는 digest, 역할, 높은 용도, 사유, 날짜/주체와 발급 시 기준을 검토한다. 새 승인자로 허용하는 것은 integrator, 이전 6개의 human 도장만 지문으로 허용한다. 사람 승인의 증거는 별도 병합이라고 코드 주석에 명시되어 있으나 실제 시스템 및 병합권한은 본 감사에서 검증하지 않았다. 따라서 AI/통합 에이전트 도장 자체를 사람의 과학 승인으로 사용할 수 없다. S의 사용자 승인 원칙과 동일한 구현이라고 보지 않는다.
- [table L83–98](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/judicial/acceptance.js#L83-L98)는 유효한 승인/철회를 등록 순서로 반영하고 현 조건을 재계산한다. 과거 도장 원본을 지우지 않고 현재 사용 자격을 바꿀 수 있는 원리다.
- [weakest L104–109](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/judicial/acceptance.js#L104-L109)는 전달된 모든 ID가 evidence용으로 인정되어야 통과한다. 하나의 필수 경로에 해당하는 AND 검사로 해석 가능. 독립적인 OR 대안·조건·추론 링크·공통 출처·증거 공동 충분성을 평가한다는 근거는 없다. 빈 ID 배열을 전달하면 함수 자체에서 missing이 비므로 ok가 참이 되는 코드 형태다. 실제 호출자가 빈 목록을 허용하는지는 미검증이므로 결함 재현이 아니라 경계 시험 후보로 기록한다.
- [accept L272–276](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/judicial/reliability.js#L272-L276)의 종 조건은 종 정보를 얻었을 때의 불일치를 막는다. 종이 미상이면 이 분기만으로 거부하지 않는 형태이며 다른 검사에서 막히는지 미확인. AITIA에는 종 외 매트릭스·시간·농도·방법·관심량·설계와 적용 근거 등 다차원 scope가 필요하다.

## 4. 기존 주장 층: 근거 간 충돌과 부분적 철회

[claims.js L19–39](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/judicial/claims.js#L19-L39)는 살아 있는 주장/근거 줄을 선별하고, supports·contradicts 및 absent·direct/inferred 등으로 상태를 계산한다. 근거 행의 철회 가정, 관찰 철회 및 주장 철회를 반영한다. 지지와 반박이 동시 존재하면 contested, 반박만 존재하면 refuted, 지지 없음 unsupported, 간접 inferred, 종이 다른 직접 지지 supported_elsewhere 등의 상태를 산출한다. 이것은 **등록된 근거 행의 상태 판단**이지 논문에 반박 한 줄이 있다는 이유로 현실 가설이 참/거짓이라는 일반 과학 원리가 아니다. 근거의 품질/선택 편향·반박 타당성 및 충분성은 별도 검토해야 한다.

[ruleView L43–69](https://github.com/Duckiteat/make-bio-database/blob/fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d/judicial/claims.js#L43-L69)는 규칙의 개별 칸, 없으면 전체 칸 또는 옛 근거 상태를 참조하고, 핵심 필드의 가장 낮은 지위를 보고한다. 복수 종의 claim context가 섞이면 species를 null로 fieldState에 넘기는 분기가 있다. 실제 다른 관문이 혼합을 막는지는 미확인. 다른 context의 지지를 목표 종의 직접 근거로 승격하지 않는지 시험해야 한다. 기존 국소 상태 계산을 임의의 연구 논증 그래프에 그대로 복사하지 않는다.

## 5. AITIA 정당화 스키마의 연구 후보

B: Accept(record, use | db, ref, approval, estimation).

AITIA: Eligible(premise, target_claim, role, use, scope, evidence_snapshot | criterion, authority). 이 식은 API 시그니처가 아니라 작업 관계의 개념 표시다. B의 인정과 AITIA 관계 사이의 필요한 확장점은 **주장별 역할과 범위, 필요/충분 및 대안 경로, 관측 독립성과 추론의 타당성**이다.

| 질문 | 서로 다른 지위 예 |
|---|---|
| P의 현실 내용은 현재 어떤 근거가 있는가? | 잠정 지지/미확인/반박/범위 밖 |
| P가 Q에 대해서 어떤 역할인가? | 실험 입력/가상 가정/관심 가설/해석 전제/판정 기준 |
| P가 다른 맥락에서 적격이어도 여기서 가능한가? | 확립 범위 내 / 조건부 근사 / 외삽 / 미확인 |
| P를 사실 전제로 쓰는 추론 링크가 타당한가? | 논리/역문제/통계/인과의 적용 검토 |
| P가 철회되면 Q는? | 해당 지지 경로 중단; 독립·적격·충분 경로가 있으면 유지 가능; 없으면 보류 |
| P의 실행은 가능한가? | 가상 실행에서 가능할 수 있으며 실측 승격 금지 |

단순 예: J(Q) = (E1 ∧ E2 ∧ L12) ∨ (E3 ∧ L3). E는 목적·맥락에서 적격 전제, L은 해당 도출 링크 적격성을 나타낸다. E1이 철회되면 첫 경로는 차단하지만 별도의 E3/L3가 충분할 때 Q 자체가 거짓이 되는 것은 아니다. E3가 E1의 원자료를 변환했을 뿐이면 독립 대안으로 세지 않는다. 모든 확률적 증거를 이산 불 대수로 환원하는 이론은 아니다. 논증의 증거 합성에는 모형과 공동 분포/의존 조건이 필요하다.

42의 정정은 기존 인정 시스템을 **폐기**할 이유가 아니라 영역 제한적 일반화 후보를 추출할 이유다. 이미 동일 원리가 존재해도 연구 효과·표현의 일반성·신규성은 독립적인 비교가 필요하다.

## 6. 위험과 시험 계획 입력

B-PA1: 같은 기록이 서술/비교에는 적격, 검증에는 미확인; 같은 결과에 대한 서로 다른 전제 자격을 비교(PA-T01).
B-PA2: 잘못된 규칙으로 정확한 관측값 예측, 적격 전제에서 보조 가정 오류로 예측 실패. 결과와 전제·추론 실패 구별.
B-PA3: 필수 전제 및 독립/공통출처 대체 경로 철회(PA-T02/XWT04); 빈 근거, 승인 후 상태 저하, 적용 종/시료/장치가 다른 경우.
B-PA4: 추정·모델 선택·가설 생성에 노출된 자료의 ID/파생 바꾸기와 검증 누수(PA-T03/XWT06).
B-PA5: 통합 에이전트/사용자 권한, 도장·해시와 실제 심사 동의 구별 및 기록 재생.
각 시험은 아직 실시하지 않았다. [47](47_R07_INTEGRATED_VALIDATION_AND_DECISION_PLAN.md)에 통합한다.

추가 확인: 실제 데이터와 전체 판정 관문/호출자, 문헌·철회 등록부와 실제 심사, 데이터의 전처리·노출 관계, 엔진의 현재 소스 경로/시험/실측에 대한 타당화. 지금 등급을 AITIA의 확정 스키마나 과학 표준으로 편입하지 않는다.

# R07-H — Small-happiness의 동역학·규칙 실행·이력 원리 v0.1

- 관리 ID: AT-R07-H | 2026-12-19 KST
- 기준: [H 고정 커밋](https://github.com/Duckiteat/Small-happiness/tree/9c506c34038e134ae5089ae0da7dcecfb952ae63)
- 지위: [43](43_R07_LEGACY_ASSET_AUDIT_AND_THEORY_MAP.md)의 C/D/T/U 정적 표본 대조. 게임 실행, 테스트 통과, 과학적 타당성은 확인하지 않았다.

## 1. 확인된 동적 구조

| 소스 | 실제 관찰된 구조 | AITIA 후보 |
|---|---|---|
| [causal.ts](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/causal.ts#L40-L112) C | 정의/패턴/상태 조건과 규칙 컴파일 | 동적 스키마의 행동 모형; 상태 및 조건/효과/연결대상 개별화 |
| [causal.ts advance](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/causal.ts#L155-L218) C | 시간 전진, 조건에 따라 예약·발화·취소, 이전 상태에서 동시 조건 판정, 진행 법칙 연계 및 반복 제한 | 조건부 실행 계약·지연·동시성·기전 순서·중단을 표현 |
| [step.ts](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/step.ts#L41-L74) C | 계층별 실행 순서·공간/상태 갱신 | 실행 순서의 명시, 공통 자원·스케줄의 경계 |
| [world.ts](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/world.ts) C | 인스턴스·상태 키·관계·최근 상태 변경 | 정의·인스턴스·실행 상태의 분리 후보 |
| [rng.ts](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/rng.ts) C | 난수의 관리 상태 | 난수 환경/시드 기록; 과학적 확률 모델 검증과 별개 |
| [patch.ts](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/patch.ts#L266) 및 [gate.ts](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/gate.ts#L501) C | 데이터 변경 합성, 관문 함수 | 변경을 명시하고 스키마·불변식·실행 조건을 재검증하는 연구 후보 |
| [receipt.ts](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/receipt.ts#L270-L319) 및 [audit.ts](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/audit.ts#L102) C | 사건 순서·연결·해시·상태 접기 비교, auditLog | 실행 trace, 검증자 책임, 변경/재현 이력 |
| [gaps.ts](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/gaps.ts#L128) C | 여러 receipt와 등록부로 미충족/관측 공백 보고 | 미모델·시험 커버리지와 보류 항목 |
| [test/receipt.test.ts](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/test/receipt.test.ts) T | 영수증 관련 시험 정의 | 타당화할 별도 공격 사례의 출발점; 실행하지 않음 |

이 기능은 H의 게임 세계를 대상으로 존재한다. 자연 현상의 기전 방정식·실제 실험 과정·물리 제약과 같다는 주장이 아니다.

## 2. 동적 스키마의 최소 후보

정의 D, 해당 실행의 세계 상태 x, 맥락 C, 입력 u, 규칙 집합 R, 전이 T, 실행 환경 e, 사건 기록 L을 별개로 둔다. 조건부 전이는 x(t+δ) = T_R(x(t),u,C,e)라는 작업 표현으로 논의할 수 있다. 확률적 실행에서는 동일 입력의 단일 출력 대신 분포/난수 및 독립성 조건을 추가한다. 이 표현은 모든 뇌·세포·물리계가 동일한 시간/이산 상태를 쓴다는 주장이 아니다. 생물학적 시간 규모, 농도/단위, 공간 구조, 불확도, 관측 연산은 M01–05에 따라 따로 모델링한다.

- 상태 저장과 전이의 정의(무엇이 가능) 구별.
- 모델/시뮬레이터의 내부 가상 인과와 실험에서 확인된 인과 구별.
- 규칙 실행 위치/시간·발화 조건과 그 규칙이 현실적이라는 근거 구별.
- 사건의 소프트웨어상 원인 참조와 정당화 전제·논증·증거의 네트워크 구별.

## 3. 구현에서 보이는 중요한 한계/반례 후보

아래는 **코드에서 읽을 수 있는 경계의 연구 후보**이며, 버그 재현 또는 전체 동작 분석 결과가 아니다.

### H-L01 동시 실행 의미
[advance L176–188](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/causal.ts#L176-L188)에서는 동일 시각 예약의 조건을 먼저 판정한 뒤 정렬된 순으로 발화/효과를 반영한다. 이것이 참조하는 조건의 사전 스냅샷은 공통이어도 쓰기 충돌의 결과가 모든 순열에서 같다는 보증은 없다. 같은 대상에 상반되는 두 효과, 공유 자원, 역작용이 있는 경우 조립 계약의 동시성·우선순위·원자성 또는 충돌 보류가 요구된다. XWT02·MH02/07에 연결.

### H-L02 공집합의 의미
[#holds L244–249](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/causal.ts#L244-L249)의 on 패턴은 존재하는 대상 하나 이상, onAll 패턴은 모든 대상의 충족 여부를 배열 연산으로 판정한다. 배열이 비었을 때 every는 참이고 some은 거짓이다. 실제 게임 도메인의 불변식이 공집합을 배제하는지는 미확인. 과학적 조건의 '모든 관측에서 정상'은 측정 대상이 0개인 데이터에 곧바로 적용할 수 없다. 대상 존재, 관측 여부, 품질·수량 조건을 계약에서 분리한다.

### H-L03 최근 사건과 충분한 원인 설명
[#why L221–231](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/causal.ts#L221-L231)은 조건 충족 상태 중 가장 최근 변경 사건을 예약의 원인 참조로 택한다. 로그에서 직전 동작을 추적하기에는 적합하지만, 다수의 필요 조건, 배경 요인, 공통 원인, 모든 정당화 경로를 의미하지 않는다. 생물학적으로 복수 요인이 모여 결과를 발생시키는 경우 단일 cause 이벤트만으로 검증 근거를 복원할 수 없다. 존재하는 기록은 보존하고 별개 전제·화살표를 설계한다.

### H-L04 해시와 재현
[verifyReceipts L270–319](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/receipt.ts#L270-L319)에서 사건의 앞뒤 연결, 시각, 순번, 재계산된 해시, 과거 원인 참조, 집계/마감 상태를 대조한다. 이 검사는 로그의 내적 일관성에 관한 것이다. 신뢰할 수 있는 최초/최종 기준점 및 별도 관측이 없으면 허위 로그나 잘못된 물리 모형을 일관되게 기록하는 일이 가능하다. 로그 접기와 버전 고정 재실행, 소프트웨어 명세 준수, 현실 타당화의 구별이 필요하다.

### H-L05 유한 실행과 의미 보존
[advance L188–192](https://github.com/Duckiteat/Small-happiness/blob/9c506c34038e134ae5089ae0da7dcecfb952ae63/src/core/causal.ts#L188-L192)의 반복 제한은 실행이 무제한 발화해 자원을 쓰는 위험을 제어하는 보호 수단이다. 발견된 한계/중단을 생물학적 안정성 또는 가설 반증과 동일시할 수 없다. 시간 단계·해상도·근사 경계와 중단의 원인을 구별한다.

## 4. 실험법으로 확장할 때 공유할 수 있는 것과 없는 것

예: ELISA의 가상 상태 변화(결합, 세척, 발색, 측정)를 조건부 규칙으로 표현하는 것은 가능성 있는 설계다. 그러나 실제 농도 c와 결합 효율 e, 광학 전달 g를 연결할 수치는 시료·키트·기기 및 실증 자료에서 온다. 게임 규칙의 시간과 물리 시간, 상태 등급과 농도/확률, 난수와 실측 잡음을 자동 매핑하지 않는다. M05 VVUQ(33–37) 계약 및 M04 각 관측/불확도 카드를 사용한다.

일반 의미의 구조 변경을 시험하려면 규칙 추가·삭제·조건 수정·표현 해상도 변경의 목적과 허용 범위를 명시하고, 변경 전후 동일 입력/독립 입력, 모델 정확도·불변식·정당화 손실·총비용을 함께 비교한다. 상태 전이는 전제 승인 도장을 발급하는 책임이 없다(42).

## 5. 다음 시험과 미결

- XWT02: 공유 자원·동일 시간 상충 효과·선후 조건. 단독 및 결합, 적용 순서, 불변식 대조.
- XWT03: 관측 모형 및 불확도에서 구별할 수 없는 동역학을 별도 가설로 보존.
- XWT06/07: 완전히 재현 가능한 오류 로그, 잘못된 규칙으로 예측 적중 또는 적격 규칙에서 예측 불일치.
- PA-T01~03: 상태와 실행 기록/정당화 자격을 별도 표시, 거짓 가설의 시나리오 계산은 허용하되 사실 근거 승인 금지.
- MH02·07·08: 상태/규칙 기반 방법과 적합한 기존 시뮬레이터/고정 모델/변경 관리의 독립 비교와 비용. 실제 실행·자원, H의 전체 테스트·모듈 경계와 실제 새 도메인 타당성은 미검증.

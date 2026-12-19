# R07-S — SCHEMA_DATA의 카드·관계·정본과 조립 원리 v0.1

- 관리 ID: AT-R07-S | 2026-12-19 KST | 정적 표본 감사
- 기준: [S 고정 커밋](https://github.com/Duckiteat/SCHEMA_DATA/tree/253c43008b9241ad5f0c72fe448c4d62765643c4). C/D/T/U 표시는 [43](43_R07_LEGACY_ASSET_AUDIT_AND_THEORY_MAP.md) 참조. 실행·코드 수정·시험 통과 확인 없음.

## 1. 실제 구조와 정보의 최소 단위

| 관찰 대상 | 확인한 기능 | AITIA 전용 시 변경/추가할 조건 |
|---|---|---|
| [card.schema.json](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/schema/card.schema.json#L4-L79) D | 고정 식별자, 한 개념 한 카드, A0–A3, 쓰는 때/피할 때·비용, 원천·관계·상태 | 주장 문장과 구조 표현, 단위·변수·맥락, 성립 조건, 실제 근거/가정의 지위 분리 |
| [module.schema.json](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/schema/module.schema.json) D | 역할이 다른 카드, 의존 모듈, 조립 순서, 기대 결과·시험 지정 | assume/guarantee 계약(13), 공유 자원/순서·역작용, 과업별 유효성, 독립 교란 시험 |
| [compare.schema.json](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/schema/compare.schema.json) D | 비교를 개별 기록으로 관리 | 동일한 연구 목적/비용/조건에서 독립 성능·적격성의 비교; 단어/개념 유사도만으로 채택 금지 |
| [tools/schema.mjs](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/tools/schema.mjs#L299-L328) C | 모듈 참조 및 의존·조립 검사 | 유효 참조 ≠ 의미적 결합 타당성 |
| [tools/schema.mjs pullAI](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/tools/schema.mjs#L786-L830) C | 목적 선택된 키에 대한 자료 출력 및 관련 모듈 의존 확장 옵션 | 수신 계약에서 필요한 맥락·버전·정당화 근거 완전성 증명/보류; 총비용 비교 |
| [governance/authority.json](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/governance/authority.json) D | 사용자 결정·승인, AI 제안 역할 | 과학적 승인 권한과 실험 담당의 독립성·감사, 실제 승인 시스템 검증 |

카드 관계의 허용 어휘는 specializes, instance_of, uses, pairs_with, alternative_to, conflicts_with다. 이들은 구조적 분류와 조립 관계로는 유용하지만, 과학적 지지(supports), 반박(contradicts), 측정 파생(derived_from), 정당화 의존(depends_on_as_premise), 조건부 함의, 실행 인과의 서로 다른 의미를 이 목록에 모두 집어넣으면 오류를 낳는다. AITIA 연구에서는 관계를 분리하는 필요성을 시험한다. 새 관계 타입을 곧바로 S에 추가하자는 구현 명령은 아니다.

## 2. 상태와 출처의 실제 수준

[S STATUS](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/docs/STATUS.md#L17-L74)의 보고 수치: 카드 216(자체 128/외부 88), stable 8, 관계 311, 비교 45, 모듈 9/stable 1, 외부 출처 120 중 대조 110(그중 일부 확인 필요 20), 미대조 10, 자체 원문 도장 없음 3. 거부 시험 57 및 기능 시험 8이 기재되어 있다. 이 수치를 독립 산출하거나 시험을 실행한 것은 아니다. stable은 그 카드/모듈의 사용 경험이지 일반 연구 진실의 표시가 아니다. 보고서의 현재 낡은 카드 0은 등록 기준에 대한 상태다.

특히 [sources.json](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/sources.json#L1-L9)에서 B의 카드 추출 원천 기준은 2026-11-18, merge #13, 3cb1bf81d176d86291ea1cabc1b67fa5dc3fb0a9다. 이번 B 감사 기준 fb53c5f4ab3f25c74d7d0ffea942b9be047e2e2d와 다르다. 두 커밋 간 변경량·순서·의미 변화는 따로 대조하지 않았으므로 편입 전에 차이/계약 재검토가 필수다. 0 stale을 최신 B와의 일치 증거로 사용할 수 없다.

[staleness](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/tools/schema.mjs#L109-L124) 및 원문 대조 도장의 검사는 정해진 스냅샷의 변경·참조 상태를 추적하는 기능 후보이다. 원문을 요약한 카드의 진위나 독립 관측을 기계적으로 보증하지 않는다.

## 3. 기존 모듈의 이론 대응

[MODULES](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/docs/MODULES.md)에서 9개 모듈을 확인했다. MOD-02만 stable로 표시되어 있으며, 아래 5개를 집중 감사했다. 나머지 01–09의 전체 조립 의미를 모두 검증한 것은 아니다.

| 모듈과 근거 | 주요 카드 | 적용 후보 | 제약 |
|---|---|---|---|
| [MOD-01 정본](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/docs/modules/MOD-01.md#L16-L60) | 0001/0003 고정 ID, 0192 정본, 0015 추가전용 값, 0017 해시 사슬, 0034 계산된 상태, 0016 이중 시간 | 실측/문서 버전·근거 수정 이력, 당시에 알 수 있었던 판단 재구성 | 독립적으로 신뢰하는 머리 해시·시각·작성자가 필요, 전체 체인 재작성이나 거짓 관측 등록 방지 보증 아님 |
| [MOD-04 검증](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/docs/modules/MOD-04.md#L18-L57) | 0029 거부 사례, 0030 변이, 0026 회귀 기준, 0027 한계, 0028 결함 위치 | 정당화 규칙 위반 공격, 의미 회귀 시험 | 거부 사례에 포함되지 않은 과학 오류는 자동 검출 불가 |
| [MOD-06 관측·근거](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/docs/modules/MOD-06.md#L18-L58) | 0117 원관측, 0019 맥락, 0022 원수치, 0020 파생, 0101/0102 근거 필수·모름, 0023 불확도, 0024 용도, 0025 가정, 0160 가설/사실 | 07·12·20–32·42의 기록 후보 | 이 모듈의 저장소 내 거부 시험은 문서상 아직 글뿐. 실제 표본과 통계적 근거 미확인 |
| [MOD-08 순수 엔진](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/docs/modules/MOD-08.md#L18-L55) | 0043 순수 엔진/도메인 지식, 0175 참조 방향, 0114 실행/지식, 0191 수치 결합, 0166 사례 데이터화 | 02·13·33–37 실행 계약과 사실 층 분리 | 모든 시뮬레이터가 순수 함수이어야 한다는 경험 법칙이 아님; 모델·난수·환경 계약 검토 |
| [MOD-09 예측/판정](https://github.com/Duckiteat/SCHEMA_DATA/blob/253c43008b9241ad5f0c72fe448c4d62765643c4/docs/modules/MOD-09.md#L19-L65) | 0033 사전등록, 0032 검증자료 차단, 0113 원출력, 0145 기준 없음≠통과, 0193 구분 불가≠일치, 0135 범위, 0119 데이터 분리, 0157 원인 배제, 0156 민감도, 0115 기준+변형, 0194 TOST | 22·38·39·42 예측과 판정 | 이 저장소 시험은 문서상 글뿐. TOST는 적정 동등성 한계·설계와 가정을 갖춰야 한다. 사전등록 해시가 실제 접근 차단을 증명하지 않음 |

이 모듈들은 **함께 고려해야 할 원형 기능군**의 실례다. 카드 하나가 하나의 물리적·생물학적 최소 구성이라는 증거는 아니다. 원래 S의 작업 단위와 AITIA의 실험법·주장 단위가 일치한다고 가정하면 안 된다.

## 4. 구조 전달의 정당화 계약 — 제안

전송의 정본 구조 S0, 변경 Δ, 수신 환경 C, 복원 F(S0,Δ,C), 목적별 해석 M을 두자. 동일한 전체 구조와 부분 표현에서 해당 목적의 해석이 보존되는 조건
M(F(S0,Δ,C), C) = M(Sfull,C)
를 정의할 수 있다. 이는 정확한 참조, 버전, 필수 속성, 맥락, 파생 구조·해석 조건이 충족될 때의 조건부 표현이다. 구조 변경으로 압축률이 개선되는가는 MH03/08의 별도 경험적 질문이다. 절대적 의미 동등성을 가정하지 않는다.

반례: S0의 카드가 비교 연구에서만 사용 가능한 농도 값을 포함한다. 수신자가 최신 키트의 사실 전제로 이를 가져오면 구조는 동일하게 복원되더라도 정당화는 실패한다. 출처 버전을 누락한 Δ가 다른 수신기에서 다르게 해석되면 바이트 절감은 오류 비용으로 상쇄된다.

## 5. 전에 정한 이론의 대조 및 시험 입력

- MH01/03: 표준 스키마·고정 필드·일반 그래프/캐시·문서 참조를 함께 기준선으로 포함. 카드의 개수가 아니라 의미 보존, 유효 관계, 누락, 전달량 및 총비용 측정.
- MH07/08: 조립/교체 가능성은 실험 질문. MOD-06 관측과 MOD-09 판정 계약의 조립이 단독 대비 나아지는지 동일 자원·독립 사례로 비교.
- 42 PA-T03 및 XWT05: 가정 카드·관측 카드·주장의 역할 및 scope가 출력에 유지되는지. 단순 카드 참조를 정당화로 오인하는 경우 거부.
- 필요한 추가 읽기: 원천 기준과 현재 B의 실제 diff; 카드 전체의 의미 의존·모듈 등록·실제 사용자 승인 이력; 테스트와 보호된 기준선의 검증. 과학적 타당화 별도.

# 원자료 지도 (SOURCE_MAP)

`sources/` 아래 원자료 80개를 **어디에 쓰는지** 기준으로 다시 묶은 색인이다. 원자료는 받은 그대로 두고 고치지 않는다. 고칠 내용은 `docs/`에 쓴다.

- `sources/theory_v0.19/`: 이론 묶음 v0.19 (00–51, 장부, 로드맵).
  - v0.18과 비교해 48–51이 새로 생기고 장부가 바뀌었다. v0.18은 git 이력에 남아 있다.
- `sources/business_plan_original/`: **원문 사업계획서**(hwpx와 추출 텍스트). AITIA의 출발점. 이론과 사업 연구는 이것을 정교화하거나 바꾼 것이다. 대조 결과는 `docs/reviews/ORIGINAL_PLAN_ALIGNMENT.md`. 부록 1(에피네프린–글리코겐 분해 시뮬레이션, 26쪽 PDF와 추출 텍스트)도 여기 있다. 재현 결과는 같은 검토 문서 3-1절
- `sources/business_v0.8/`: 사업 연구 v0.8. 지난 판본은 `ARCHIVE/`에 있다.
- `sources/plans_2026-12-21/`: 외부 계획 문서 2개(수치 안정성·다중해상도 v0.1, NMR 응용·후속 실험 v0.1). 받은 그대로(DCS-09). ID 매핑은 `docs/IDS.md` §5

표의 **쓰임** 칸:

| 표시 | 뜻 |
|---|---|
| **K** | 핵심 엔진 설계에 직접 씀 |
| **B** | 비즈니스 모델에 씀 |
| **X** | 나중에 붙일 확장의 근거 |
| **–** | 배경. 필요할 때만 읽음 |

## 1. 먼저 읽을 것 (전체를 잡는 7개)

| 파일 | 한 줄 요약 | 쓰임 |
|---|---|---|
| theory/48–51 JUSTIFICATION (J01–J04) | **핵심 엔진의 사양서.** 적격성 A(P;Q,r,C,K_t,Π), 경로 j=(P_set,L,C,G,S), 반박/무효화, 갱신 7단계, ELISA C0–C7 경로 α–δ. **선행 이론(ATMS, Dung)을 직접 중복 후보로 적어 두었다** | **K** |
| theory/42_PREMISE_ELIGIBILITY… | **이론의 핵심.** 결과의 성패와 전제의 정당화 자격은 별개의 축이다. 역할 4종, 상태 6종, J(Q)=경로의 OR | K |
| theory/47_R07_INTEGRATED_VALIDATION… | 정당화 스키마, 계약 C01–12, **최소 시험 세트 §4.1(A–F)·§4.2(대체 경로)**, 평가 지표 | K |
| theory/46_R07_BIO_DATABASE… | make-bio-database의 인정 (기록, 용도)·주장 상태·철회 코드 분석. 엔진의 출발점 | K |
| theory/40_M06_ELISA_END_TO_END… | ELISA 가상 경쟁 가설 4개, 공통오차 상쇄 반례. **첫 데모 사례** | K B |
| business/BR01_05_OUTPUT_ECONOMIC_VALUE_MAP | 기능 → 산출 → 업무 → 가치 → 구매 사슬, 가치 계산식, 제공 형태 A–G | B |
| business/AITIA_BUSINESS_RESEARCH_PLAN | BH01a–e 가설, 수요 증거 단계 D0–D5, BR02–10 순서 | B |

## 2. 이론 묶음 (theory_v0.19)

### 2.1 기초 스키마 R00 (00–10)
| 파일 | 요약 | 쓰임 |
|---|---|---|
| 00 THEORY_MAP | 연구 지도, 공통 전제 | – |
| 01 STRUCTURE_SCHEMA | 구조 표현, 정보 단위 | K (데이터 모델) |
| 02 DYNAMIC_SCHEMA | 조건부 전이, 규칙 | X07 |
| 03 COMPOSITION_PROTOCOL | 결합, 전달 | X05 |
| 04 EXPERIMENT_PROTOCOL | 조작, 실험 설계 | X08 |
| 05 VERIFICATION_PROTOCOL | 검증, 판별 | K |
| 06 HYPOTHESIS_SCHEMA | 가설 명제, 생성 | X03 |
| 07 EVIDENCE_SCHEMA | 증거, 판정, 갱신 | K |
| 08 META_HYPOTHESIS | 독립 경로, 메타가설 | – |
| 09 STRUCTURAL_PLASTICITY | 구조 변경, 불변성 | – |
| 10 LEGACY_THEORY_CROSSWALK | 선행 설계 대조, XW01–12 쟁점, XWT01–08 시험 | – |

### 2.2 이론 심화 R01–R06 (11–18)
| 파일 | 요약 | 쓰임 |
|---|---|---|
| 11 STRUCTURAL_INFLUENCE | 관계 유형, 영향 전파, 재평가 조건 (XW01·06) | K (영향 분석) |
| 12 OBSERVATION_MEASUREMENT_UNCERTAINTY | 관측 연산, 식별성, 불확도, 판정 보류 | K X01 |
| 13 ASSUME_GUARANTEE_COMPOSITION | 기능 계약, 결합 반례 | X05 |
| 14 REVERSE_SEARCH_HYPOTHESIS_GENERATION | 역탐색, 후보 생성, 생성과 판정의 분리 | X03 |
| 15 CONTEXT_PREMISE_REVIEW | R00–R04 중간 점검, 원래 발상과 사업계획 6영역 | B (배경) |
| 16 INFORMATION_SELECTION_AND_PURPOSE | 목적별 정보 가치, EIG/EVSI | X03 X08 |
| 17 INTEGRATED_THEORY | 기능 F1–F9 원형(§3), MH01–08, 사업계획 대응(§11) | K B |
| 18 CLAIM_REGISTER_R06 | 원문 ID 235개 색인 (R06 시점에서 멈춤, 이후 ID는 미반영) | – |

### 2.3 방법론 M00–M06 (19–42)
| 파일 | 요약 | 쓰임 |
|---|---|---|
| 19 FOUNDATION | 방법론 편입 기준 C01–12 | – |
| 20 MEASUREMENT_CALIBRATION | 계측 용어, 교정/소급, LOD/LOQ, 불확도 전파, ELISA 예시 | X01 |
| 21 PROBABILITY_STATISTICAL | 보장 카드 14개, 분포 층, 통계 계약 | X02 |
| 22 EXPERIMENTAL_DESIGN | DOE, 별칭, 최적/적응 설계 | X08 |
| 23 ASSAY_KNOWLEDGE_MAP | 기법 9종 공통 지도, 공개 데이터 후보 5개 | X06 |
| 24 ELISA | 검량, 이분산, 역추정 | **X01 (첫 확장)** |
| 25–32 | Western, qPCR, dPCR, Flow, LC-MS, NMR, Microscopy, Sequencing | X06 |
| 33–37 M05 | 시뮬레이션 모델군, VVUQ, 기법별 모델 대응 | X07 |
| 38 HYPOTHESIS_VALIDATION_CYCLE | 가설 → 예측 → 판별 → 관측 → 갱신 순환 | K X03 |
| 39 DISCRIMINATION_AND_EVIDENCE_REVISION | 판별 수학, 증거 승격 조건 | K X03 |
| 40 ELISA_END_TO_END | (1절 참조) | K B |
| 41 METHOD_EVALUATION_R07_HANDOFF | 사업계획 대조, 방법 비교 시험 8개. **§2 5-3 행은 42가 대체함** | B |
| 42 PREMISE_ELIGIBILITY | (1절 참조) | K |

### 2.4 기존 자산 감사 R07 (43–47)
| 파일 | 요약 | 쓰임 |
|---|---|---|
| 43 LEGACY_ASSET_AUDIT | S/H/B 세 저장소와 설계서 A의 역할 지도, 증거 등급 C/D/T/U | K |
| 44 SCHEMA_DATA | 카드/모듈/조립 (비공개 리포, 이 세션은 접근 불가) | K (설계 카드) |
| 45 SMALL_HAPPINESS | 게임 엔진의 상태·규칙·영수증 | X07 (우선순위 낮음) |
| 46 BIO_DATABASE | (1절 참조) | K |
| 47 INTEGRATED_VALIDATION | (1절 참조) | K |

### 2.5 정당화 스키마 J01–J04 (48–51)
| 파일 | 요약 | 엔진에서 |
|---|---|---|
| 48 FOUNDATIONS (J01) | 작업 정의 D01–D15, 전제 역할 9종(ELISA 예시), 적격성 5값과 판단 기준 7개, **판단 축 4개**(P 증거 상태 / P 역할 적격 / L 링크 타당 / Q 지지) | 데이터 모델, 상태 값 |
| 49 PATHS_AND_DEFEATERS (J02) | 하이퍼에지 경로, 결합 6종(공동 필요·충분·보완·독립 대안·**토대 공유**·상충), rebut/undercut, 빈 집합·순환·전이 오류, 의존 증거의 우도비 이중 계산 예, **ATMS·Dung 선행 이론** | `support`, `independent`, 거부 사례 |
| 50 TRANSFER_AND_REVISION (J03) | 맥락 이전 조건, **변경 유형 8종 × 영향 시작점**, 갱신 절차 7단계, 정적 DAG에서 국소 갱신이 옳을 조건, AGM·PROV | `impact`, `asof` |
| 51 META_HYPOTHESIS_AND_ELISA (J04) | ELISA C0–C7 주장별 전제·링크, 경로 α–δ와 철회 시나리오, H/P/H_s/H_m/MH 구분, **비교 시험 JMETA-T01–06**(T03 기준선 = ATMS) | 첫 데모 사례, 평가 장치 |

### 2.6 관리 문서
- AITIA_RESEARCH_LEDGER.md: 이론 진행 장부 v0.18 (묶음 v0.19 안의 파일). 변경 이력 표에 행 사이 빈 줄이 있어 표가 깨진다. 원자료라서 고치지 않는다.
- AITIA_RESEARCH_ROADMAP.md: 이론 로드맵 원본 (R00–R07).

## 3. 사업 연구 묶음 (business_v0.8)

| 파일 | 요약 | 쓰임 |
|---|---|---|
| AITIA_BUSINESS_RESEARCH_PLAN_v0.1 | (1절 참조) | B |
| BR01_01 INPUT_PROCESSING | 외부 정보 → 개념 층 → 기능 계약. 매핑 분리 (R2RML 비교) | X05 |
| BR01_02 PRIMITIVE_INPUT | 입력 정보 다축 분류 (표현·의미·확보·맥락·역할·검증) | K (관측 기록 칸) |
| BR01_03 PRIMITIVE_OPERATIONS | 원형 연산 OP01–12 | – |
| BR01_03A STATISTICAL_COMPOSITION | 통계 의존·불확도 결합 계약 SC01–08 | X02 |
| BR01_04 FUNCTION_REGISTRY | F1–F9 기능 계약 카드, 공통 양식 FC | K B |
| BR01_05 VALUE_MAP | (1절 참조) | B |
| BR02_01 INDUSTRY_MAP | KSIC 21개 대분류 × 업무 후보 60개, 실제 확인 조직 X1–X5 (E1 수준) | B (진입 후보 고르기) |
| BUSINESS_PLAN_RESEARCH_PLAYBOOK_v0.7 | 사업계획서 작성 도구 카드 BP-T01–21 | – (사업이 정해진 뒤에 씀) |
| AITIA_BUSINESS_RESEARCH_LEDGER_v0.8 | 사업 가설 장부 BH01a–e. 전부 D0 | B |

## 4. 리포 밖 자산 (엔진의 재료)

| 자산 | 위치 | 이 세션 접근 | 엔진에서 쓸 것 |
|---|---|---|---|
| theorymain M0 커널 | 이 리포 `claude/awesome-galileo-ek70g8` 브랜치 `tools/ledger.mjs` (Node, 1,096줄) | 읽기 가능. 2026-12-19 실행 결과: 거부 사례 47/47 통과 | 해시 사슬 JSONL, 근거 수준, 상태 계산, 거부 말뭉치, 사전등록/판정 분리 |
| make-bio-database (B) | github.com/Duckiteat/make-bio-database (공개) | clone 가능 | `judicial/acceptance.js` (기록, 용도) 인정, `claims.js` 근거 상태, `protocol.js` 사전등록 |
| SCHEMA_DATA (S) | Duckiteat/SCHEMA_DATA (비공개) | 불가 (세션 범위 밖) | 설계 카드 SCH-####, 조립 모듈 MOD-01–09 |
| Bench Rehearsal ELISA 설계서 (A) | 사용자 개인 계정의 ChatGPT 라이브러리 링크 | 불가 | C0–C7 주장 사다리, 노드/화살표 분리 → [DECISIONS D5](DECISIONS.md) |

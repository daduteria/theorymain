# M05 — 시뮬레이션 수학·가상 실험·계산 신뢰 이론 지도 v0.1

- ID: AT-SIM / 2026-12-19 KST
- 지위: 방법론 이론 초안. 실제 시뮬레이터 구축·실행, 실측 검증, 성능 주장 없음.
- 상위: [19 방법론](19_EXPERIMENT_STATISTICS_SIMULATION_FOUNDATION.md), [22 DOE](22_MODERN_EXPERIMENTAL_DESIGN_AND_IDENTIFICATION.md), [23 실험기법](23_M04_ASSAY_KNOWLEDGE_MAP.md). 기존 R00–06 및 M00–04의 가설·문서는 수정하지 않는다.

## 1. 핵심 질문 및 전제

시뮬레이션은 실제 세계 자체가 아니라 명시된 모델과 입력·계산 조건에서 발생하는 결과를 산출하는 계산 실험이다. 이로부터 수학적 귀결·예측 후보·설계의 조건부 성능을 얻을 수 있으나 현실의 기전·확률분포·인과를 자동 입증하지 않는다. 실제 관측이 어떤 세계와 양립하는지 평가하려면 측정·설계·현실 타당화·대안 설명이 필요하다.

세 독립 역할:
1. Mechanistic M: 상태, 관계, 제약과 전이 법칙. 관측 대상의 변화 (x) 생성. 구조가 달라지면 법칙 또는 상태공간 자체가 바뀔 수 있다.
2. Observation O: 상태에서 기기 신호 (y), 분할·샘플링·처리·선택 기록 (r) 생성. 관측 개입이 상태에 영향을 준다면 M과 양방향 결합한다.
3. Statistical A: 반복된 조건부 데이터 생성과 추정·판정·실험설계의 평가. 실제 관측과 합성 관측의 provenance를 분리한다.

설계 d 또는 사전에 정의된 적응 정책 π: 개입·시간·측정·배정·중단 조건 및 정보 획득 선택.
일반 모형은 역사 h와 공유 변수 U에 조건부인 상태 전이 (p_M(x_{t+1}|h_t, d_t, U)), 관측 (p_O(y_t|h_t,x_t,d_t,U)), 기록 선택/처리 (r=T(y,S)), 분석/결정 (A(r,d))을 연결한다. 결정론 모델은 해당 전이의 퇴화 분포로 표현 가능한 경우가 있다. 이 표기는 공통 계약의 후보이지 모든 시스템이 Markov이거나 같은 시간격자·확률 모형이라는 가정은 아니다.

## 2. 서로 다른 분류축을 유지

| 축 | 예 | 선택 근거 |
|---|---|---|
| 모델군 | ODE, PDE, DAE, CTMC, SDE, MD, QM, ABM, FBA, surrogate | 상태·시간·공간·기전·확률의 필요한 표현 |
| numerical solver | Runge–Kutta, BDF, finite elements, SSA, optimization | 수학적 문제 유형, 안정성, 정확도·비용 |
| sampling/inference | MC/QMC, MCMC, SMC, bootstrap, ABC | 불확도 전파, posterior, 분포/추정 성능 |
| 계측 전방 모형 | 검량, 광학 PSF, 분광, 점유, 증폭, read/count | 실제 기기·시료와 관측량의 의미 |
| 평가 목적 | prediction, policy, sensitivity, power, discrimination | 용도, 손실/오류, 독립 검증 |
| 교환 규약 | SBML, SED-ML, FMI, ODD, MIASE | 모델·실험·모듈·기록에 따라 다른 범위 |

SSA는 CTMC의 지정된 가정 아래 경로를 생성하는 방법이며 실제 분자계가 그 가정을 만족한다는 증거는 아니다. Solver의 오차가 작아도 구조오차가 클 수 있다. 시뮬레이션 결과와 동일 생성기의 합성 데이터를 비교하는 것은 자기일관성 시험일 뿐 독립 현실 검증이 아니다.

## 3. AITIA 스키마 역할과의 대응

| 기존 역할 | M05 확장 항목(제안) |
|---|---|
| [구조 스키마](01_STRUCTURE_SCHEMA.md) | 상태변수·차원·보존·공간 해상도·계층·모수/경계·구조 버전·참조 |
| [동적 스키마](02_DYNAMIC_SCHEMA.md) | 미분/전이/사건/확률법칙, 적용 조건, input/output, 시간/공간, solver 요구 |
| [결합 프로토콜](03_COMPOSITION_PROTOCOL.md) | 단위·시간·공유 잠재원인·초기/경계·사건 순서·mapping·오차 및 보존 계약 |
| [실험 프로토콜](04_EXPERIMENT_PROTOCOL.md) | 대조·개입·배정·배치·샘플링·가상/실제 구별, 허용 설계와 분석 계획 |
| [검증 프로토콜](05_VERIFICATION_PROTOCOL.md) | code/solution verification, calibration, validation, numerical/measurement uncertainty |
| [가설 스키마](06_HYPOTHESIS_SCHEMA.md) | 경쟁하는 구조·전이·모수·관측 가설의 구별, 반례 관측과 대안 |
| [증거 스키마](07_EVIDENCE_SCHEMA.md) | 근원·범위·독립성·불확도·모델/코드/데이터 버전·지위·재현 조건 |
| [정보 선별](16_INFORMATION_SELECTION_AND_PURPOSE.md) | 목적별 관심량·판별 가치·비용·보류·추가 측정 |

이 구조는 기존 파일의 기능 표기와 충돌 여부를 후속 검토할 연구상 연결이며 구현 형식 확정이 아니다. 핵심은 숫자 전송만이 아니라 그 숫자를 만드는 가정과 법칙, 유효 범위를 보존하는 것이다. 구조 전달이 실제 통신비용·해석비용을 줄이거나 탐색을 개선한다는 것은 별도 비교 가설이다.

## 4. 시뮬레이션 편입 계약 후보 (AT-SIM-C01–12)

| ID | 의무 기록 | 누락/불충족시 |
|---|---|---|
| C01 | 연구 질문, interest/estimand, context of use, 대안 | 용도 보류 |
| C02 | 상태 정의·단위·스케일·초기/경계·제약 | 물리 해석 보류 |
| C03 | 구조·전이·모델 출처 및 가정·적용 범위 | 현실 예측 보류 |
| C04 | 모수·입력·공분산·불명 영역 및 출처 등급 | 불확도 정량화 보류 |
| C05 | 계측 변환·오차·선택·검량 및 관측단위 | 실측 비교 보류 |
| C06 | solver/algorithm 설정·난수·허용오차·정확도 및 비용 | 수치 신뢰 보류 |
| C07 | 독립 단위·개입·배정·관측·적응 정책, 분석 및 결과 지표 | 추론 성능 보류 |
| C08 | code/solution verification·benchmark·오차 기록 | 계산 정확성 주장 보류 |
| C09 | calibration 데이터·모수 제약·식별 가능성·fit 기준 | 추정/기전 해석 보류 |
| C10 | 별도 현실 validation·타깃·참조오차·수용 기준·범위 | 용도 적합성 주장 보류 |
| C11 | uncertainty/sensitivity·discrepancy·결합/전파·실패 | 위험/예측 범위 보류 |
| C12 | 원본/코드/실험 명세/버전·난수·결과·근거 상태·재현 및 책임 | 재현·증거 연결 보류 |

모수 상태 원칙: measured, externally sourced, calibrated, assumed, unknown, not applicable을 구별한다. '문헌에서 봄'은 현재 기기/시료의 calibrated/validated 값이 아니다. 서로 다른 값의 범위를 한 분포로 임의 합치지 않는다. 모르는 분포는 구간/시나리오/미상으로 유지한다.

MG0 (C02,C05), MG1 (C04,C07,C09), MG2 (C03,C06,C08,C10,C11), MG3 (C01,C12 및 연결 전체)의 편입 관문은 19의 공통 체계와 함께 점검한다. 각 MG는 다른 MG를 자동 대체하지 않는다. MG2 미통과 시 합성 탐색은 조건·한계를 붙여 허용할 수 있으나 실제 증거로 승격하지 않는다.

## 5. 검증 가능한 경험 가설 후보 및 비교 시험 (AT-SIM-T01–06)

아래는 M05의 미래 연구 설계 후보이며 R06의 MH 및 18의 고유 ID에 더하지 않는다. 평가 지표·비교군·단위·독립 평가자료·계산 예산·최소 효과/비열등 마진·실패 조건을 결과 보기 전에 합의해야 한다. 현재 숫자 기준은 미결.

| ID | 연구 질문 | 비교 및 지표 | 기각/제한 근거 예 |
|---|---|---|---|
| T01 | 기전 구조로 제한한 모델이 경쟁 경험 모형보다 범위 내·변화 조건에서 잘 예측하는가? | 같은 자료·예산 및 독립 조건, 예측 오차·interval coverage·계산량 | 대조법 대비 이득 미달/보장 파괴 |
| T02 | 실제 관측 모델을 넣으면 가설 식별 및 위험 보정이 개선되는가? | 단순 관측 vs qualified O, 별도 기기/시료, 오분류/coverage/QC | 실제 오류가 같거나 악화; O의 타당성 부족 |
| T03 | 조건부 결합 계약이 오류를 탐지하거나 줄이는가? | 동일 모델 고립/결합, 잘못된 단위/clock/상관 조건, 탐지율·거짓경고·수치 오차 | 결합 실패 미탐지·추가 비용 과다 |
| T04 | 구조의 공유·변경 전달이 비용/재현에 이득인가? | 전체 명세 vs 참조+diff 및 기존 SBML/FMI/워크플로 방법, 같은 fidelity/검증, 총 bytes·시간·실패율 | 의미 누락·불일치·총비용 이득 미달 |
| T05 | 합성 성능 예측이 실제 설계의 비교 성능을 보정하는가? | 사전 assessment vs 독립 실제 실험, 판별율·calibration·불확도 및 비용 | 실제 결과와 systematic discrepancy, 범위 밖 전이 |
| T06 | 후보 별 예측 기반의 선택이 단순 규칙/기존 DOE 대비 정보/결정 가치가 있는가? | 고정 비용, 경쟁 모형과 독립 반복, 선택 후 실제 오류·효용 | 선택된 설계의 독립 이득 부재 또는 편향 악화 |

metatheory와의 연결은 조건부: T03·T04가 결합·변경 연구를 보강할 수 있지만 T01/T02 등 하나의 긍정 결과만으로 MH07/08의 통합 효능을 보장하지 않는다. 유리한 사례만 고르는 selection bias를 통제해야 한다.

## 6. 세부 문서 지도

- [34 기전 모델군](34_M05_MECHANISTIC_MODEL_FAMILIES.md): 모델 종류별 방정식·스케일·solver의 가정·계산 반례.
- [35 관측 및 통계 시뮬레이션](35_M05_OBSERVATION_STATISTICAL_SIMULATION.md): 데이터 생성 모델, UQ/MC, ADEMP, 통계 성능과 모형 내부 검증.
- [36 V&V/UQ·교환 규약](36_M05_SIMULATOR_VVUQ_AND_EXCHANGE.md): 계산 정확성, 식별/교정, 독립 타당화, 불확도·결합, 기존 표준/도구의 역할.
- [37 M04 기법 연결](37_M05_ASSAY_SIMULATION_CROSSWALK.md): 9개 기법별 어떤 모델/변수/데이터가 필요한가 및 가상 판별 계산.

## 7. M06 입력 및 남은 조건

M06은 가설–기전–관측–실험 설계–검증–갱신의 연결을 실제로 구분 가능하게 만드는 방법론 연구다. M05의 경쟁 모형 집합, 관심량, 조건부 forward prediction, 계측/분석, solver error, calibration/validation 자료 분리, 비용, 대안 후보 밖 미상 상태를 받아 각 경쟁 가설에 판별 관측과 반증·보류 기준을 배정한다. 가상 비교와 실제 검증은 분리. M04의 공개 데이터 5개 ID 및 후보는 아직 확보/분포 적합/실측 모수 검증을 거치지 않았다. 실제 데이터 기반 검증 및 R07 비교 설계 이전에는 적용 타당화 미완료 표시를 유지한다.

## 8. 근거/출처 및 범위

- NASA-STD-7009B, Standard for Models and Simulations: https://standards.nasa.gov/standard/nasa/nasa-std-7009 — 용도 및 모델/시뮬레이션 신뢰성 관리. AITIA가 이 표준을 준수하거나 어떤 분야의 규제 요구를 충족한다는 뜻이 아니다.
- Morris, White, Crowther (2019), Using simulation studies to evaluate statistical methods, https://pmc.ncbi.nlm.nih.gov/articles/PMC6492164/ — ADEMP 및 Monte Carlo uncertainty.
- Waltemath et al. (2011), Minimum Information About a Simulation Experiment (MIASE), https://doi.org/10.1371/journal.pcbi.1001122 — 재현에 필요한 명세. 기존 모델 교환/실험 규약이 이미 있으므로 AITIA의 독창성·우위는 주장하지 않는다.

출처 관련 공개 설명·발췌를 확인한 1차 문헌 정리이며 도구 전수 비교·체계적 문헌고찰·실행 검증이 아니다.

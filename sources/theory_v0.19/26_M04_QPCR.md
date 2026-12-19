# M04-03 — qPCR/RT-qPCR: 증폭 곡선과 초기 양의 역문제 v0.1

- ID: AT-M04-QPCR / 2026-12-19 KST
- 방법론 카드. 특정 표적·서열·생물 시스템, 실험실 조작 조건은 설정하지 않는다.
- [23 공통](23_M04_ASSAY_KNOWLEDGE_MAP.md), [20 계측](20_MEASUREMENT_CALIBRATION_AND_METROLOGICAL_TRUST.md), [27 dPCR](27_M04_DPCR.md).

## 1. 증폭 및 관측
qPCR은 핵산의 증폭과 관련된 형광 신호를 반복 관측하고 초기 표적량을 추정하는 방식이다. dye 기반과 서열 특이적 probe 기반 등의 검출 연산이 다르다. RT-qPCR은 RNA를 cDNA로 변환하는 추가 관측/변환을 포함한다. 원 RNA량, 역전사 효율, 증폭 가능한 핵산 수, 최종 형광은 서로 다른 양이다.
초기 표적량 X → 추출/역전사(적용 시) → 증폭 가능한 양 N0 → 주기별 유효 증폭 → 형광 및 배경 → Cq(정량 cycle)와 curve → 검량/정규화 → 목표 비교.

## 2. 자료 단위 및 계보
- raw: well별 cycle index 및 fluorescence, baseline, threshold 정의, software 처리 버전.
- 곡선 파생: Cq, 증폭 효율(검량 또는 곡선 모델), 해당되는 specificity/melt/대조 정보, 검출/비검출 상태.
- 참조: known quantity/기반 검량값, 농도 단위, matrix/상태, 배치 및 불확도.
- 생물학적 추정: 복제 수/농도 또는 상대 발현, target·reference, RT/추출·시료 계보. 독립 sample과 technical wells 구별.

## 3. 전방과 역추정
이상화한 국소 exponential 구간에서 N_t=N0(1+E)^t (0<E≤1을 이상적 효율 설정으로 둠). 형광이 F_t=B+k·N_t에 근사한다면 baseline B 및 threshold에 따라
Cq≈[log((F_thresh−B)/k)−log N0]/log(1+E).
따라서 동일 검출 구조·효율인 유효범위에서 Cq=a+b log10 N0, b=−1/log10(1+E), E=10^(−1/b)−1. 실제 곡선 초기 noise·후기 plateau 및 inhibition, reference/sample 차이가 모델을 바꿀 수 있다. slope에서 구한 E가 이상적 범위를 벗어나면 실제 효율 확정 대신 검량·희석 오차·matrices 등을 검토.

ΔΔCq의 2^(−ΔΔCq) 변환은 효율이 target/reference 및 조건에서 동일하게 100%에 가깝고 안정된 참조를 쓰는 등 가정에 조건부. 효율 차이는 모델 기반 보정 및 검량 필요. 참조 변화는 원 목표량의 변화와 다르다. Cq 차이가 작아도 표적의 RNA량·활성이 항상 그 비율로 다르지는 않다.

## 4. 확률 분포와 통계
| 층 | 후보 | 근거/제한 |
|---|---|---|
| 초기 분자 표집 | Poisson 이상화, 낮은 copy의 stochastic sampling | independent random sampling, 실제 추출/분할·검출오류 |
| raw curve residual | 연속오차/이분산·주기 상관 | fluorescence trace·baseline drift·plateau; cycle 독립 금지 |
| Cq | 검량 유효 구간에서 근사 연속분포·계층 | 낮은 농도에서 미검출/왜도/이분산·cutoff |
| 농도/fold | 비대칭, log scale 근사·검량 error propagation | 역변환 및 참조의 covariance |
| sample-level contrast | 적절한 paired·혼합효과/회귀, CI | 실제 독립 unit, 가정·다중성·missing |

미검출 Cq에 임의의 cycle 최대치를 대입하면 오류모형 및 관심량이 바뀐다. 관측 경계·실패·censoring 구별. Cq residual 정규근사와 초기 핵산 수의 정규성은 다르다. 원자료의 범위별 잔차와 독립 QC를 조사한다.

## 5. 설계와 판별
독립 시료·donor, RT/추출·run·well 구조와 actual assignment; 검량/참조, 음성/부적절 증폭/RT 의존성 평가 대조, inhibition 및 matrix, 신호 특이성과 참조 안정성. 필요한 대조의 목적을 저장하고 실제 수용 수치는 실험 자료·제조사 검증 및 분야 기준으로 정한다. 처리와 RT/plate 배치 혼입, dropout, threshold 설정 차이, reference 변화는 모델의 타당성을 제한.
표적 transcript 신호가 상대적으로 변해도 단백질량/활성, 전사율/분해율 중 어떤 원인이 변했는지, 기능 및 기전은 별도 근거 필요.

## 6. 산술 반례·M05
가상 동일 효율 E=1에서 target의 Cq 차 2 cycle은 4배의 초기 양 차이에 대응한다(방향은 Cq 낮은 쪽이 초기 양 높음). 효율 E=0.8이면 같은 2 cycle은 1.8²=3.24배. 모델이 다르면 통계 해석도 다르다. 실제 시료의 E는 미확보.
모의 입력 N0, 증폭 및 RT efficiency 분포, curve 모델·cycle correlation, threshold 및 background, dropout/false detection, calibration covariance, run/biological variation. synthetic truth 검량 오차/포괄률 및 real QC/independent data 확인 분리.

## 7. 출처·데이터
- Bustin et al. (2025), [MIQE 2.0](https://doi.org/10.1093/clinchem/hvaf043): Cq-검량·효율 식·불확도/오차 문제 관련 공개 본문 발췌 확인. 보고 가이드라인 전수 검토 없음.
- [RDML](https://rdml.org/) 및 [RDES](https://rdml.org/rdes.html): qPCR 데이터 교환·amplification/melting 자료의 구조 확인. 실제 RDML/RDES 파일 다운로드·검증 없음.
- 실제 데이터 요구: raw fluorescence/cycle, reference 및 known quantities, 검량 반복·sample identity, 효율 및 대조, 미검출과 분석 규칙. 특정 공개 연구 accession 미확보.

**주장 상한:** 지정 표적을 검출한 증폭 신호 및 해당 변환에 조건부인 핵산의 양/상대량. 기능·기전 단독 확정 금지.

# M04-04 — dPCR: 분할·이진 검출·Poisson 역추정 v0.1

- ID: AT-M04-DPCR / 2026-12-19 KST
- 이론 카드, 실험 레시피·표적 관련 구현 아님.
- [23 공통](23_M04_ASSAY_KNOWLEDGE_MAP.md), [21 통계](21_PROBABILITY_STATISTICAL_INFERENCE_AND_TRUST.md), [26 qPCR](26_M04_QPCR.md).

## 1. 관측 구조
digital PCR은 표적을 여러 작은 분할에 분포시켜 주로 endpoint에서 표적 검출 양성/음성 분할을 계수하는 방식이다. 분할 하나에 표적이 0개·1개·여러 개 있을 수 있어 양성 분할 수=분자 수가 아니다. 신호 분류, 분할 volume 및 random occupancy의 통계적 모델이 정량의 핵심.
원 표적 상태 → 추출/역전사 등 → 분할별 분자 점유 → endpoint 신호 → 양성·음성·모호/제외 class → occupancy inference → 농도/비율.

## 2. 실제 기록
- 분할별 형광(channels), amplitude distribution, accepted/ambiguous/failed partition, classification 및 threshold version.
- 유효 분할 N, 양성 K, 음성 N−K, 분할 부피 v 및 근거, input 처리 및 단위.
- sample/run/replicate lineage와 volume·dilution 등 변환의 불확실성. 독립 생물 시료와 기술 분할 구별.

## 3. 조건부 수학
동일 부피, 독립적 무작위 분배의 Poisson occupancy n_i~Pois(λ), λ=cv(분자의 정의 및 volume 단위 일치), 적절한 검출 및 분류라는 이상화.
P(n_i=0)=exp(−λ), p=P(n_i≥1)=1−exp(−λ), K~Binomial(N,p) (독립·공통 p 조건).
p_hat=K/N, λ_hat=−log(1−K/N), c_hat=λ_hat/v.
K=N이면 유한한 plug-in λ 추정치 없음, K=0이면 λ_hat=0이나 참 농도 0 확정 아님. 아래/위 신뢰 경계, 검출능, 독립 오류와 배경을 고려. finite sample bias가 있을 수 있다.
Var(λ_hat)≈p/[N(1−p)] via delta method, interior p 및 적절한 n, 분할 독립일 때의 근사. p의 유효 이항 구간을 monotone 변환하여 λ 구간 얻는 방법도 가능; volume/공유 bias 별도. 비균일 v에서 단일 평균 volume으로 대체하면 exp의 비선형성으로 편향 가능.

## 4. 분포 층
| 층 | 모델 | 보장 제한 |
|---|---|---|
| 분자 점유 | Poisson | 독립 무작위 할당·동일 volume 근거 |
| 분할 검출 | Bernoulli/mixture | 실제 형광·false pos/neg·모호 분할 class |
| 양성 분할 합계 | Binomial | 공통 p·독립 조건, 비균일 시 Poisson-binomial/계층 후보 |
| 농도 추정 | 비대칭 역변환, 근사·구간 | 경계 p≈0,1 및 volume 오류 |
| 생물 반복 | 효과·계층/공유 run | 분할 수 ≠ 독립 biological n |

false positive α_f와 false negative β_f 가정 시 P(class+=1)=α_f+(1−α_f−β_f)p. 점유 및 분류오류가 동시에 미지이면 양성 비율 하나로 세 변수를 식별할 수 없다. “절대 정량”은 별도의 standard curve가 불필요할 수 있다는 의미이지 기준 volume·분류·회수 오차 없이 진실이라는 뜻은 아니다.

## 5. 설계·실패·판별
독립 sample/추출/RT/run 및 분할, 검출 및 volume 신뢰, 양성/음성/분류 모호성·inhibition·부피 분포, 대상 상태(복합 결합, 분할 독립성 위배) 및 손실, 희소/포화. 기준 대조·추가 독립 관측 필요; 구체적 조건 및 허용한계 미확보. 기술 분할의 정밀도와 실제 집단 추론을 분리. 핵산 복제량/비율은 해당 생물학적 기전을 직접 증명하지 않음.

## 6. 산술 예시 및 M05 입력
가상 N=1000, K=200이면 p_hat=0.2, λ_hat=−ln(0.8)=0.22314 분자/분할. 추정 점유 분자 총수≈223.14, 양성 분할 200과 차이. delta SE(λ)≈sqrt(0.2/(1000·0.8))=0.01581. 독립 이상화일 때만 해당. v=미상이라 실제 농도는 제시하지 않는다.
M05: occupancy simulator, volume distribution, false positive/negative/correlated partitions, amplitude mixture·분류·exclusion, matrix effect 및 sample hierarchy. 성능은 가상 truth의 편향·구간포괄·경계 동작, 독립 참조와 비교로 검증. 실제 분포·모수 미확보.

## 7. 출처·데이터
- [dMIQE2020 — The Digital MIQE Guidelines Update](https://academic.oup.com/clinchem/article/66/8/1012/5880117): Poisson 점유 조건과 음성비율 기반 정량의 공개 관련 문단 확인. 실제 장비별 분할 수/오류/분포를 보고하지 않음.
- 실제 데이터 요구: 원 amplitude/class, accepted partitions, volume 및 불확도, sample/run lineage, controls·reference. 논문·보조 데이터에서 확인할 후보이나 특정 재사용 가능한 raw dataset 미확보.

**주장 상한:** 주어진 점유·분류·분할 부피 모델에서의 측정 가능한 핵산 양. Poisson 가정·오류·대상 정의에 조건부; 실험/분석 실증 없음.

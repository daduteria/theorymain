# M05-02 — 계측 시뮬레이션, 확률 계산 및 통계적 가상 실험 v0.1

- ID: AT-SIM-OBSSTAT / 2026-12-19 KST
- [33 총괄](33_M05_SIMULATION_THEORY_MAP.md), [34 기전](34_M05_MECHANISTIC_MODEL_FAMILIES.md), [20 계측](20_MEASUREMENT_CALIBRATION_AND_METROLOGICAL_TRUST.md), [21 통계](21_PROBABILITY_STATISTICAL_INFERENCE_AND_TRUST.md), [22 DOE](22_MODERN_EXPERIMENTAL_DESIGN_AND_IDENTIFICATION.md), [23 기법](23_M04_ASSAY_KNOWLEDGE_MAP.md).
- 모의 데이터 생성 및 평가의 이론. 현재 실제 assay 데이터·모수 확보, 난수 생성·수치 시뮬레이션·모형 fitting·실험 및 프로그램 구현 없음.

## 1. 기전과 관측의 결합

기전 모형 x~p_M(x|θ,d)에서 관심 상태 x가 결정 또는 확률 변수가 된다. 실험 설계 d, 계측 모수 φ, 데이터 선택 S에 따라 raw y~p_O(y|x,φ,d), 기록 r=T(y,S), 분석 A(r,d)를 얻는다고 가정한다. 지정 데이터 생성 모델의 결합 분포:
p(x,y|θ,φ,d,M,O)=p_O(y|x,φ,d)p_M(x|θ,d)
조건부독립 구조가 정의된 경우에 해당하며 외부 공통 원인/연계 모수 및 비독립 오차가 있으면 결합이 바뀐다. 측정이 원 상태를 바꾼다면 d 및 observation dynamics가 기전에 feedback을 준다. 단순 순방향 pipe로 강제하지 않는다.

관측 방정식 예 y=g(x,φ)+ε. 이는 additive noise의 특수 경우일 뿐. count, binary detection, censoring, saturation, ratio, selected data, spatial/time dependent/heteroscedastic, event/partition models를 구별. 단위/범위/독립 단위를 확인한다.
- 계측 simulation에서 known x가 주어지는 경우와 calibration에서 모르는 x/φ를 역추정하는 경우는 다른 문제.
- synthetic y가 실제 자료 분포를 반영하는지는 참조·원자료/고장·환경 조건에서 validation해야 한다.
- practical/structural identifiability가 없는 x,θ,φ의 역추정은 정밀한 solver 및 많은 합성/실측 반복으로 자동 해결되지 않는다.

## 2. 불확실성과 모의 생성의 종류

| 구분 | 예 | 모의/평가 조건 |
|---|---|---|
| process variability | 개별 시료, 확률적 반응 | 실제 생성 모델 및 표본구조, process vs measurement 분리 |
| measurement error | sensor·calibration uncertainty·matrix | 유효 범위·noise/dependence·독립 QC |
| parameter uncertainty | fitted kinetic coefficient 및 covariance | likelihood/prior/data 및 추정 범위 성립 근거 |
| model discrepancy | omitted mechanism·잘못된 관측 모델 | 대안 모형, 외부 자료, discrepancy의 식별 문제 |
| numerical error | discretization, precision, approximate solver | 계산 검증 및 resolution/stopping criterion |
| sampling/Monte Carlo error | finite independent runs, autocorrelation | 반복 수/ESS·MCSE, algorithm bias |
| design/selection uncertainty | dropouts, exclusion, gating, sequential stopping | 실제 policy/sampling mechanism·오류 보장 |
| transport uncertainty | domain/lot/개체 및 환경 변경 | 외부 validation·재검증 범위 |

Aleatory variability와 epistemic uncertainty의 구분은 모델·지식·관심량에 조건부. 모든 항이 자동으로 독립/가산적이지 않다. known/distribution-assumed/uncalibrated scenario/range-only/unknown 지위를 표시. unknown에 임의 분포를 강제하지 않고 민감도 또는 판단 보류.

단순 연속 입력에서 관심량 Y=f(Z)와 근사 선형화 J=∂f/∂Z, Cov(Y)≈J Cov(Z) J^T. nonlinear/boundary/large error 및 covariance uncertainty가 크면 근사 한계. JCGM 101은 측정모델의 확률분포 전달을 위한 Monte Carlo를 다룬다. 공동 입력 분포·measurement model의 정당성이 선행해야 한다.

## 3. 여러 종류의 Monte Carlo

Monte Carlo는 하나의 물리 법칙이 아니라 난수 표집을 이용한 계산 계열이다.

| 계산 방법 | 목적 | 조건 및 한계 |
|---|---|---|
| 직접 forward sampling | 입력 분포→출력/불확실성 전파 | 올바른 joint input law, model/solver |
| standard MC integration | 기대값·확률 적분 | iid, finite relevant variance for standard SE |
| importance sampling | 희귀 사건/적분 효율 | support와 weights, finite variance, weight degeneracy |
| stratified sampling/LHS | 입력 공간 coverage 및 variance reduction | joint dependencies 유지·분석 목표 |
| QMC/RQMC | 저 discrepancy 점·적분 | 함수 구조/차원/변환 및 randomization; iid MCSE 적용 금지 |
| MCMC | posterior/target distribution sampling | invariant distribution, mixing/convergence, effective sample size 등; 독립 draws 아님 |
| SMC/particle filtering | sequential latent state/posterior approximation | importance weights/resampling, degeneracy, finite particle errors |
| ABC / simulation-based inference | 명시적 likelihood 평가가 힘든 simulator의 inference | prior·simulator 및 summaries/tolerance/approx model, computation calibration |
| bootstrap | observed sample의 sampling uncertainty 근사 | exchangeability 또는 적절한 cluster/block scheme; 실제 자료의 selection 구조 유지 |
| repeated DGM simulation | 분석·실험 정책 error/power/coverage 평가 | 정확히 정의한 Aims/DGM/estimand/methods/measures |

모델이 확률적이지 않아도 θ/input가 불확실하면 MC propagation이 가능하다. 반대로 SDE·SSA 같은 확률적 기전 모델은 반드시 Bayesian posterior inference를 필요로 하지 않는다.

### 3.1 표본 평균과 Monte Carlo 오차

Z_r~p(Z), iid 및 E[g²]<∞인 경우 μ=E[g(Z)], μ_hat=(1/R)Σ g(Z_r); Var(μ_hat)=Var(g(Z))/R. SE≈s_g/√R. 큰 표본에서 CLT 조건부 근사. 모델 편향 또는 입력 distribution mismatch는 R↑로 줄어들지 않는다.

가상 방법 오류율 p=.05인 독립 반복 trial: R=1,000이면 MCSE=sqrt(.05·.95/1000)=.00689; R=10,000이면 .00218. 각각 약 .689 percentage points, .218 percentage points. 이 계산은 가상의 true p에 대한 계산 정밀도이며 실제 과학적 오류율의 추정 결과가 아니다.
가상 95% normal approximation 반폭 0.005를 목표(아는 p=.05, 독립)로 하면 R≥1.96²*.05*.95/.005²≈7299.04 → 약 7,300. 실제 p 미지, rare event/효율, 근사 및 다중 시나리오에 따라 정확 binomial interval/적절한 sample planning 검토. 무효 반복을 버리지 않고 failure rate/reason 기록.

### 3.2 분포 변환과 dependence

모의 데이터가 정규분포라고 가정할 필요가 없다. dPCR class는 Bernoulli/Binomial, RNA-seq는 NB model 예, imaging은 conditional shot noise·read noise, batch와 donor effect는 상관구조를 가진다. 실제 원자료·검량·범위에 근거한 후보, 민감도 및 validation 필요.
가상 X,Y SD=1, corr ρ=.8이면 Var(X+Y)=3.6; 독립 가정은 2로 과소, Var(X−Y)=.4; 독립가정은 2로 과대. 합/차를 구하려는 목적과 joint distribution이 중요. 서로 같은 sample에서 취한 다채널 관측, 하나의 calibration curve·reference 공유, 동일 시료를 여러 기법으로 분석할 때 오류가 공통될 수 있다.
MCMC chain의 MCSE는 integrated autocorrelation/ESS 등 적절한 진단이 필요하며 draw 수 자체를 n_eff로 사용하지 않는다. predictive posterior draws와 conditional point estimate 및 plug-in simulation을 구별.

## 4. 통계적 가상 실험: ADEMP

Morris, White, Crowther (2019)의 ADEMP를 설계 비교에 연결한다. 이는 AITIA가 발명한 방법이 아니다.

| 구성 | M05/M03에 대한 질문 |
|---|---|
| Aims | 실험·분석 정책에서 확인할 성능(효과의 precision·error/power·비용·판별), 개선 및 실패 판단? |
| Data-generating mechanisms | 실제 가설 후보·parameter ranges·design·batch/measurement/missingness, well-specified vs misspecified 시나리오? |
| Estimands | 연구 대상의 참 대비/효과/분류/예측 target이 모형 안에서 알려져 있는가? |
| Methods | 해당 자료의 competing statistical methods와 분석·중단·선택 정책 및 실패 처리? |
| Performance measures | bias, variance, RMSE, CI coverage/width, Type I error/power 등과 MCSE, 자원 사용 및 실패율? |

가상 실험에서 “정확히 알려진 참값”은 DGM에서 설정된 값이다. 실제 세계 참값과 같다는 경험적 근거 없음. 훈련/튜닝/validation의 다양한 scenario, blind/holdout and external datasets를 구분한다. method 비교에서 같은 생성 자료를 사용한 paired comparison은 효율적일 수 있으나 차이의 MCSE는 paired differences 및 공동 구조로 계산. 결과가 좋아 보이는 scenario를 사후 선별하면 확인 지위를 약화.
- bias=E_sim(θhat−θ_true), MSE=E_sim[(θhat−θ_true)^2], coverage=P_sim(θ_true∈CI), error/power는 지정 null/alternative/scenario의 판단 정책 성능. reference truth와 관심량 동일 여부 확인.
- 100개의 조건에서 각각 power>.8이라고 해도 검토되지 않은 model space의 worst-case 성능은 보장하지 않는다.
- 실험 규모 n과 시뮬레이션 반복 R 분리: n은 실제/가상 한 번의 연구에 대한 독립 실험 단위 수, R은 평가 연구의 독립 반복 수. 둘의 SE·의미 다름.
- actual data fitting에서 nuisance uncertainty를 추정해야 할 경우 generator parameter uncertainty와 simulation method error를 구분. 독립 validation data가 없어 모델을 empirical truth로 확정하지 않는다.

## 5. 순차·적응 가상 실험

22의 설계 정책 π(history) 및 stopping rule을 생성 과정과 결합. 후보 모형 H, parameter θ 및 observation model, feasible designs와 actual data requests, utility/loss/constraints. 정책이 이전 결과를 통해 d를 선택하면 단일 d의 fixed-design 추론 보장을 자동 전이할 수 없다.
분석 시점·중단·모델 업데이트·대안 선택·missing failure / budget exhaustion 등 전체 경로를 포함한 operating characteristics를 모의 평가. 대안 설계의 비용과 독립 확인을 비교. EIG/EVSI는 이전 16·22의 지정 분포/손실 근거가 성립할 때 유효. 적응으로 얻은 예측·실험 결과를 prior tuning 및 independent confirmation에 재사용할 경우 근거 중복 여부 관리.

## 6. Bayesian 계산 검증과 예측 검증 구분

- Prior predictive check: θ~prior, y~p(y|θ). 사전 모형이 관측가능/물리적으로 가능한 범위와 양립하는지. 관측 자료 fitting 전 평가에 유용하지만 현실 적합을 확정하지 않는다.
- Posterior predictive check: θ~p(θ|y_obs), y_rep~p(y|θ). 선택한 feature/statistics의 mismatch 확인. 이미 fitted y_obs 재사용, 독립 외부 관측의 validation과 다르다.
- Simulation-based calibration (SBC): prior에서 θ_true, conditional data, posterior draws를 생성하고 rank behavior 등 inference algorithm의 calibration 확인. continuous dimension 및 적절한 posterior sampling 조건에서 rank의 균일성 성질을 활용. ties, autocorrelation, approximate posterior, test power 및 targeted patterns 평가. SBC가 성공해도 same assumed generator의 Bayesian 계산이 적절해 보인다는 의미이며 실제 model/prior/measurement를 검증하지 않는다.
- Independent predictive validation: external observations 및 목적·sample/conditions, pre-defined performance metric. domain shift 및 baseline 비교.

## 7. 기법 간 공통 계측 모듈 후보(조건부 표현)

| 기능 | 입력 | 모의 출력 | 주의 |
|---|---|---|---|
| response/curve | target state, coefficients, range | curve+conditional variation | saturation/nonmonotonic, uncertainty |
| amplification/partition | initial quantity, stochastic/efficiency model | fluorescence path or endpoint classes | qPCR/dPCR 구별, volume/selection |
| optical events/images | object state, PSF/mixing/photons | event features or images | detector settings, segmentation/gating |
| spectra | chemical state and spectral parameters | complex FID or time/mz signal | FT/ionization/assignment 및 overlap |
| count/read | composition/depth/model | reads/count matrix with errors | mapping/selection/pseudoreplication |
| calibration/processing | raw, standard/metadata | estimate, uncertainty, status | validity range·missing cannot become zero |
| inference policy | observations/design/estimand | decision/estimate, CI or posterior | method-specific guarantees and assumptions |

각 기법별 상세 결합과 실측 자료 상태는 [37 적용 지도](37_M05_ASSAY_SIMULATION_CROSSWALK.md). 모듈 표현이 공통이라 하여 실제 물리적 변환, 가정, 또는 통계적 validity가 동일하지 않는다.

## 8. 출처와 한계

- [JCGM 101:2008 BIPM](https://www.bipm.org/en/doi/10.59161/jcgm101-2008): 계측모형을 통한 확률분포 전달과 MC 적용 설명 확인.
- Morris TP, White IR, Crowther MJ (2019), [Using simulation studies to evaluate statistical methods](https://pmc.ncbi.nlm.nih.gov/articles/PMC6492164/), [ADEMP preprint](https://arxiv.org/abs/1712.03198): simulation performance 평가의 구조·known truth in DGM 관련 부분.
- [SciPy quasi-Monte Carlo](https://docs.scipy.org/doc/scipy/tutorial/stats/quasi_monte_carlo.html): iid MC와 QMC의 일반 설명. 실제 실행·rate 검증 없음.
- [Stan SBC](https://mc-stan.org/docs/2_39/stan-users-guide/simulation-based-calibration.html), [Predictive checks](https://mc-stan.org/docs/stan-users-guide/posterior-predictive-checks.html): 계산 calibration과 predictive fit 검토의 방법적 구별.
- 본문은 확률적 가상 모델의 산술, 기존 통계 이론 조건의 요약, 연구 제안이다. 실제 데이터의 분포를 모의 표본으로 대체하지 않았다. MC/MCMC/SMC/ABC/QMC 등 계산은 아직 실행하지 않았다.

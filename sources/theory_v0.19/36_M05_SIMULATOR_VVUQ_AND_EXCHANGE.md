# M05-03 — 계산 검증·현실 타당화·불확도와 시뮬레이터 결합/교환 v0.1

- ID: AT-SIM-VVUQ / 2026-12-19 KST
- 관련: [33 총괄](33_M05_SIMULATION_THEORY_MAP.md), [34 기전](34_M05_MECHANISTIC_MODEL_FAMILIES.md), [35 관측·통계](35_M05_OBSERVATION_STATISTICAL_SIMULATION.md), [13 결합](13_ASSUME_GUARANTEE_COMPOSITION.md).
- 지위: 용도별 이론과 기준의 연구 초안. 소프트웨어 실행·인증·모형 검량·실제 독립 자료 검증·성능 비교 미수행.

## 1. 네 가지 다른 문제

| 영역 | 질문 | 참조/평가 | 주장 한계 |
|---|---|---|---|
| Verification (code) | 수학 문제를 의도된 알고리즘으로 푸는가? | 해를 아는 문제, 제조해법, 알고리즘 unit 및 benchmark | 현실 모형의 적합성 아님 |
| Verification (solution) | 해당 문제의 계산오차가 용도에 허용 가능한가? | step/grid refinement, residual, 반복오차, conservation | solver 설정/범위에 국한 |
| Calibration | 지정 모델의 모수/관측 매개를 자료에서 추정할 수 있는가? | 적합자료·오차 모형·제약·식별성·잔차·추정 불확도 | 같은 자료 적합으로 독립 validation 불가 |
| Validation | 모델이 지정 용도의 관심량과 조건에 실제 세계와 충분히 부합하는가? | calibration에서 독립된 실측·품질·reference uncertainty·비교 통계 | 평가된 범위 및 변수 외 일반화 보장 없음 |
| UQ/민감도 | 입력·측정·계산·구조 불확도와 상호작용이 관심량/판정에 어떤 영향을 주는가? | joint distribution/범위·sensitivity·prediction interval·scenario | 모형 누락/모르는 분포는 정량적 신뢰로 환원 불가 |

검증과 타당화의 용어는 기관별 세부 정의가 달라질 수 있다. NASA-STD-7009B는 모델/시뮬레이션의 설계에서 사용·위험·건전성 등을 고려하는 공식 기준의 예다. AITIA의 준수·인증을 주장하지 않는다.

## 2. 계산 검증의 원리

- analytic benchmark: dx/dt=-kx, x(0)=x0는 x(t)=x0 exp(-kt). 수치 근사와 동일 시점/단위로 비교한다.
- manufactured solution: 미리 정한 매끄러운 해를 방정식에 대입해 source와 조건을 만든 후 계산기가 이를 복원하는지 평가. 실제 자연현상을 검증하는 것이 아니다.
- convergence: 안정적인 일관된 방법이 요구 조건에서 수렴하는지 수식/실험으로 확인한다. 근사 오차가 C h^p인 점근영역이고 C가 일정한 경우 step h를 절반으로 줄이면 절대오차는 약 2^p배 작아진다. 예 p=2라면 약 1/4. 실제 관측된 차이로 p를 추정할 때는 시간/공간/반복오차의 영향과 기준해·점근영역을 확인.
- invariant: 질량/전하/입자수/확률합 등 해당 모델에서 실제 보존되어야 하는 양, nonnegative 상태·경계·정규화·사건 처리. 모든 시스템이 질량 닫힘 또는 양수인 것은 아니며 source/sink/환경 경계가 정의되어야 한다.
- stiffness 및 stability, tolerance, floating point, 선형/비선형 residual, 이벤트 시간, tolerance sensitivity. 난수 기반 방법은 난수 생성/독립 경로/반복 불확도를 검토.
- 다른 solver와 일치하는 사실만으로 둘 다 정확하다 볼 수 없다. 공통 수식/코드 오류의 가능성, 독립 구현 또는 기준해의 필요성.

## 3. Calibration, 식별성, discrepancy

측정 방정식의 한 가지 예: y = M(d,θ)+δ(d)+ε.
여기서 θ는 모델 파라미터, δ는 실제와 모델 사이 구조적 차이, ε는 관측 오차. 해당 계층 구분이 실자료에서 식별되는지는 별도 문제다. Kennedy & O'Hagan (2001)은 모수 보정과 모델 discrepancy를 고려하는 이론을 제시한다. 보정만으로 true parameter를 복원한다는 뜻은 아니다.

예 (M(d,θ)=θd), (δ(d)=bd)이면 y=(θ+b)d+ε이다. 다른 제약이나 독립 정보 없이 자료가 θ+b만 식별하면 θ와 b를 각각 정밀하게 추정할 수 없다. 반복 횟수 증가로 총효과의 오차가 줄더라도 이 구조적 비식별성은 남는다. 더 제한적인 discrepancy, 독립 관측 또는 적절한 설계가 요구되나 그 가정도 검증 대상이다.

- structural identifiability: 지정 모형의 이상적인 관측과 조건에서 parameter/output mapping의 구별 가능성.
- practical identifiability: 현실의 유한·잡음 데이터로 추정이 충분히 제한되는지.
- profile likelihood 및 Fisher information은 상황에 따라 유용하지만 local rank/큰 표본 근사 등이 global identification 또는 실제 충분한 정밀도를 보장하지 않는다.
- 모수 값에 실측/문헌/교정/추정/미상 지위를 별도로 기록. calibration 자료·selection·추정에 활용된 검증 자료는 독립 validation으로 재사용하지 않는다.
- 예측이 정확해도 모수의 생물학적 해석이 참이라는 결론은 따로 입증한다.

## 4. UQ 및 민감도에 앞서 불확도의 정체를 기록

변동성(예: 같은 조건의 개체간 이질성), 지식 부족(예: 모수·누락 기전), 측정 및 계산 오차를 분리하며, 분류는 모델링 수준/정보에 의존한다. 상관된 입력은 joint distribution 또는 명시적 scenario로 전파. 관측 자료도 없고 확률적 근거가 없는 구간의 uniform prior를 실제 분포로 표기하지 않는다.

- local sensitivity: 근방에서 ∂Q/∂θ, 스케일 명시. 비선형·상호작용·불연속에서 한 점의 도함수는 전체 범위를 설명하지 않는다.
- global sensitivity: 입력 분포·관심량을 지정해 전체 입력 영역 평가. 독립 입력의 고전적 분산 분해에서 Sobol 1차 (S_i=Var(E[Q|X_i])/Var(Q)), 총효과 (S_{Ti}=E[Var(Q|X_{-i})]/Var(Q)). Var(Q)>0 및 독립 모수라는 가정에서 해석한다. 종속 입력에서 같은 합/기여 해석을 강제하지 않는다.
- scenario/envelope: 근거 있는 범위 또는 복수 모델. 확률이 정해지지 않은 범위는 posterior/빈도 예측구간이 아니다.
- 계산·관측·모수·process variability·discrepancy를 무조건 더하지 않는다. 선형 합 X+Y의 분산은 Var(X)+Var(Y)+2Cov(X,Y). 공통 입력이 있으면 독립성 가정 확인.
- 독립적인 계산 반복과 새로운 실제 시료 반복을 구분한다. UQ의 결과에도 수치적·MC 추정 불확도가 있다.

## 5. 용도별 신뢰와 독립 validation

확인 대상 Q와 사용 조건 D, 허용 오차/결정 위험, 평가 자료의 provenance·독립성 및 measurement uncertainty를 명시. 수행 전에 수용 기준과 metric, 비교 대상, 결과가 모순되면 어떻게 처리할지 결정. 현상 재현, 예측 precision, discriminative capacity, 모델 discrepancy, 측정·계산 비용 등 다중 축을 기록. 단일 점수는 결정이 필요한 축을 감추며, 한 축의 점수로 다른 필요조건을 대체하지 않는다.

수용 기준을 통과했다는 의미도 검증 범위에서만 유효하다. 예를 들어 training calibration 내 y fit, out-of-condition y prediction, θ의 식별, perturbation causal forecast는 서로 다른 목표. 전이된 조건의 calibration/validation 계획을 별도 마련한다. 실제 자료를 검증에 사용한 뒤 그것에 맞게 모델을 바꾸면 새로운 독립 평가가 필요하다.

## 6. 시뮬레이터의 결합 — 계약 기반, 국소 검증에서 전역 보장으로 자동 확장 금지

두 구성요소가 독립적으로 안정적이어도 결합 후 불안정할 수 있다. 가상 선형 모델:
dx/dt=-x+2y; dy/dt=-y+2x.
상대 입력을 0으로 고정하면 각각 -1의 decay rate. 결합 행렬 [[-1,2],[2,-1]]의 고유값은 1,-3으로, 양의 고유값 방향은 초기조건에 따라 증가한다. 계산기 오작동이 아니라 모델 자체의 결합 특성이다. 결합 구현에 오차·delay까지 추가되면 더욱 별도의 평가가 요구된다.

| 계약 | 확인 |
|---|---|
| 의미/단위 | 수송량·농도·좌표·reference state의 뜻, 변환 및 scale |
| clock | time grid, event order, delay, interpolation/extrapolation·동기화 |
| 경계 및 보존 | geometry, flux 방향, mass/energy/accounting, double counting |
| 확률/상태 기억 | shared latent variable, covariance, history, RNG stream 관계 |
| feedback/해결법 | 순차 교환 vs implicit simultaneous solution, algebraic loop, stability |
| 오차 전달 | coupling/step/error budget, tolerance, solver refinement, 중단 경계 |
| provenance/변경 | 참조 버전과 차분, 영향을 받는 결과·검증 범위·새 독립 검증 여부 |

AITIA에서는 계약을 [13](13_ASSUME_GUARANTEE_COMPOSITION.md)의 조건부 보장 후보와 연계할 수 있다. 개별 simulator를 모두 '검증 완료'로 표시해도 전역 결합 예측의 신뢰가 보장되지 않는다.

## 7. 기존 표준·형식·도구: 역할과 한계

| 명세 | 기존 기능 | AITIA와의 연구 접점 |
|---|---|---|
| SBML | 시스템 생물학 수학 모형을 교환하는 언어 | 기전 구조·법칙 교환, 가설의 진위 보장은 아님 |
| SED-ML | simulation experiment의 모델/변경·과업·계산·결과 명세 | 실험 프로토콜, 재현에 필요한 설정; 현실 validation 자체 아님 |
| MIASE | simulation experiment 재현에 요구되는 최소 정보의 원칙 | provenance/재현 요건 |
| FMI | dynamic model 교환 및 co-simulation용 표준 인터페이스 | 결합·교환의 기존 기준선; 실제 결합 타당성 별도 |
| ODD | agent-based / individual-based model description protocol | 모델 구조와 규칙 및 설계 의도의 명세 |

| 계산도구 후보 | 적합 가능 문제군(공식 설명 범위) | 추가 확인 |
|---|---|---|
| COPASI | 생화학 반응망의 deterministic/stochastic 등 | SBML coverage·설정·fit 검증 |
| SciPy solve_ivp / SUNDIALS CVODE | 초기값 ODE, 방법별 stiffness | event/tolerance/단위·benchmark |
| FEniCSx | 유한요소 기반 PDE | mesh/경계·수렴·물리 모델 |
| OpenMM / GROMACS | 분자 시뮬레이션 | force fields·equilibration·sampling/validation |
| NetLogo / ODD 기술 | agent-based 규칙과 실행 | event order·초기화·개체 수준 검증 |
| Stan | Bayesian modelling/inference, SBC 및 posterior predictive checks | prior/model/chain/ESS·외부 검증 |

설치는 하지 않았다. 기능 지원을 개별 버전·플러그인·라이선스·규제 환경에서 시험하지 않았다. 요구 기능별 성능·데이터 교환·손실을 비교하고 AITIA의 가설/근거/구조 영향 역할과 기존 기술의 공통 부분을 먼저 확인해야 한다.

## 8. 참고 문헌 및 공식 자료

- NASA-STD-7009B: https://standards.nasa.gov/standard/nasa/nasa-std-7009
- Kennedy & O'Hagan (2001), Bayesian calibration of computer models: https://doi.org/10.1111/1467-9868.00294
- Raue et al. (2009), structural and practical identifiability using profile likelihood: https://pubmed.ncbi.nlm.nih.gov/19505944/
- JCGM 101:2008, propagation of distributions using a Monte Carlo method: https://www.bipm.org/en/doi/10.59161/jcgm101-2008
- SBML: https://sbml.org/
- SED-ML: https://pmc.ncbi.nlm.nih.gov/articles/PMC3292844/
- MIASE: https://doi.org/10.1371/journal.pcbi.1001122
- FMI: https://fmi-standard.org/docs/main/
- Grimm et al., ODD update: https://pubs.usgs.gov/publication/70209554
- COPASI: https://copasi.org/
- SciPy: https://docs.scipy.org/doc/scipy/reference/generated/scipy.integrate.solve_ivp.html
- CVODE: https://computing.llnl.gov/projects/sundials/cvode
- FEniCSx example: https://docs.fenicsproject.org/dolfinx/main/cpp/demos/demo_mixed_poisson.html
- OpenMM: https://docs.openmm.org/latest/userguide/application/02_running_sims.html
- GROMACS: https://manual.gromacs.org/2019.5/reference-manual/introduction.html
- NetLogo Web: https://www.netlogoweb.org/docs/authoring
- Stan: https://mc-stan.org/docs/2_39/stan-users-guide/simulation-based-calibration.html ; https://mc-stan.org/docs/stan-users-guide/posterior-predictive-checks.html

공개 자료 설명/관련 발췌 확인에 한정한 1차 이론 조사다.

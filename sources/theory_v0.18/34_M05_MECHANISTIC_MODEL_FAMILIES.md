# M05-01 — 기전 모델의 수학적 계열과 스케일 선택 v0.1

- ID: AT-SIM-MECH / 2026-12-19 KST
- 지위: 원리·조건·실패 범위를 정리한 방법론 초안. 초기값/시료/기기/생물표적 유효 모수의 실제 확보 및 수치 실행 없음.
- 관련: [33 총괄](33_M05_SIMULATION_THEORY_MAP.md), [12 관측](12_OBSERVATION_MEASUREMENT_UNCERTAINTY.md), [13 계약](13_ASSUME_GUARANTEE_COMPOSITION.md), [23 기법 지도](23_M04_ASSAY_KNOWLEDGE_MAP.md).
- 예시의 숫자는 차원과 조건을 밝힌 가상 산술이다. 실제 생물 반응을 조작하기 위한 레시피가 아니다.

## 1. 모델의 진입 조건

물리·화학적 상태를 수학적 상태로 표현한다고 모든 세부 기전을 모델에 포함하는 것은 아니다. 어떤 상태/시간/공간 해상도에서 어떤 관측량을 예측할지를 정하고, 그 목적을 위해 필요한 반응·전이·보존·확률·경계 조건을 설계한다. 다음의 모델 유형은 서로 배타적이지 않다. MD와 ODE, PDE와 수치적 선형대수, 확률 모델과 Monte Carlo 같은 관계에서 **모델과 계산 방법을 같은 분류로 혼동하지 말아야 한다**.

| 모델군 | 상태 | 법칙/변화 | 선택이 적절할 조건 | 잃는 정보 및 주의 |
|---|---|---|---|---|
| ODE | 연속 농도·평균량·상태 | 시간 미분 | well-mixed 근사/연속량, 구체적 속도 함수 | 공간 정보·개별 사건의 변동 |
| DAE | 미분 상태+대수 제한 | 미분과 보존/구속식 | equilibrium 또는 algebraic constraints가 필요한 경우 | consistent initial conditions, index 및 branch |
| PDE | 위치·시간의 장 | 확산·수송·반응 등 | 공간 구배와 경계가 관심량에 영향을 줄 때 | 연속장 근사, mesh/경계·geometry |
| 이산시간/논리·네트워크 | 유한 또는 연속 노드 상태 | 업데이트·edge rules | 구조/정성 패턴·경로 후보 비교 | 시간·양·rates가 미정이면 정량 예측 불가 |
| CTMC/CME/SSA | 정수 분자수 등의 이산 상태 | 확률적 점프 | 저수 copy/사건 변동, 주어진 Markov jump model | 잘 섞인 반응 가정·propensity·비Markov |
| SDE | 연속 확률 상태 | drift + diffusion | 적절한 diffusion 근사 또는 명시 stochastic dynamics | 경계, 희귀 이벤트·이산성 손실 |
| MD | 입자 좌표·운동량 | force field/Newton | 원자 수준 구조·움직임 및 sampling 목적 | force field·스케일·sampling/양자 전이 |
| QM/전자구조 | wavefunction/density 등 | Hamiltonian/전자구조 | 전자 상태 및 반응 에너지 등 필요한 질문 | 계산 근사, 환경, electron/nuclear treatment |
| ABM | agent별 상태·위치·상호작용 | 규칙·스케줄·확률 전이 | 개체 이질성/국소 규칙/공간 창발 | 규칙 유일성·update order·scale |
| FBA/constraint-based | flux vector | 정상상태·제약·최적화 | metabolic network의 steady-state 가능 플럭스 | 시간동력학·실제 객관함수·대안 최적해 |
| hybrid/multiscale | 서로 다른 상태 표현·시간척도 | 결합/사건·경계 | 한 종류로 관심량 표현 불가 | mapping/시간 동기·보존·결합 오차 |
| empirical/surrogate | feature·출력/저차원 | 통계적 또는 학습된 관계 | 계산 비용 또는 특정 범위 예측 | 외삽·인과·원상태 식별/오차 전이 |

## 2. 유한차원 결정론 동역학

### 2.1 화학·생물학적 반응망의 ODE

상태 x∈R^n, 입력/조작 u(t), parameter θ에 대해 dx/dt=f(x,t,u,θ), 초기 x(t0)=x0. 반응망에서는 dx/dt=S v(x,θ,u): S는 화학양론/상태전이 행렬, v는 속도 벡터. S의 열 하나가 한 사건의 순변화를 표현하되 단위 및 부피·농도 변환을 명시한다.

조건부 예: 닫힌 두 상태 A↔B, 일차 전이, constant k1,k2≥0. dA/dt=−k1 A+k2 B, dB/dt=k1 A−k2 B. A+B=C 일정. C와 k1+k2>0인 경우 A_eq=k2 C/(k1+k2), A(t)=A_eq+(A0−A_eq)exp[−(k1+k2)t]. A만 측정하더라도 C 신뢰 및 초기상태에 따라 식별 범위가 달라지며 실제 분자구조에서 두 상태만 존재한다는 보장 없음.

보존 조건: 왼쪽 nullspace의 w^T S=0이면 해당 닫힌 모델에서 d(w^T x)/dt=0. 경계·유입·유출·단위 변화가 있으면 수지가 바뀐다. positivity/invariance는 f의 성질과 적절한 수치법에 조건부. 모든 ODE의 해가 유일/전역 존재/비음수라고 가정하지 않는다. 적절한 연속성·국소 Lipschitz는 초기값 문제의 국소 존재·유일성에 관한 조건의 예다.

### 2.2 DAE와 정적 관계

F(t,x,xdot)=0. 예: fast equilibrium 관계와 느린 질량수지를 함께 표시할 때, 모든 변수가 독립 미분 상태는 아니다. 초기값은 대수 제한에 합치해야 함. 모델의 index·해 branch·constraint 유지 및 solver 적합성 별도. 단순히 빠른 반응을 삭제해 equilibrium을 강제하면 관심 시간대와 observable이 달라질 수 있다. 대수 steady condition도 실제 공간/시간 전반의 정상상태를 증명하지 않는다.

### 2.3 동역학과 계산 알고리즘 구별

- explicit Euler: x_(n+1)=x_n+h f(x_n,t_n). 적절한 정칙 조건·고정 시간 구간에서 일차 전역 정확도. RK 계열은 여러 평가를 결합해 고차 근사를 구성할 수 있지만 방법별 조건이 다름.
- stiff 문제: 빠른 안정 모드와 느린 관심 모드 때문에 명시적 적분의 stability 제약이 심해질 수 있다. BDF·implicit RK 등 적합한 방법 후보. stiffness는 단순히 “변화가 크다”라는 뜻 아님.
- 예시 x'=−k x, k=10 time^-1, h=.25 time → Euler multiplier 1−kh=−1.5: 진폭 증가 및 음수 발생; 해 x(t)=x0 exp(−kt)는 양의 x0에서 양수로 감소. 선형 test equation에서 explicit Euler absolute stability는 |1−kh|≤1(경계에서는 감쇠되지 않을 수 있음), strict asymptotic decay는 <1. 양수 보존은 h≤1/k라는 더 강한 조건(이 특정 모델).
- adaptive tolerances는 local error estimate 및 solver 기준을 다루며, 전역 관측오차/세계 오차를 직접 보장하지 않는다. 이벤트 분해능·실시간 상태 제한·결합 오차 등은 별도.

## 3. 연속장 PDE 및 공간 계측 관계

예: ∂c/∂t = ∇·(D∇c) − ∇·(v c) + R(c,x,t), c(x,t0)=c0(x), boundary conditions. 농도 c, 확산계수 D(length²/time), 속도 v(length/time), 반응항 단위 c/time. geometry, boundary, 초기값, coefficients 및 공간적 불균질, 수송/반응 관계가 핵심.

Fick diffusion의 물질수지는 boundary flux 및 source/sink에 의존. no-flux 닫힌 영역, 반응/생성 없음이면 ∫ c dx 보존(적절한 해 조건). absorbing/inflow boundary에서는 해당 보존식 변경. diffusive characteristic time L²/D는 이상화된 스케일 추정이며 정확한 시간상수/모든 boundary의 해가 아니다.

수치법 후보:
- finite difference (격자 derivative 근사)
- finite volume (control volume flux balance)
- finite element (weak formulation 및 basis/mesh)
- spectral method (basis expansion)
각각 정칙성, domain, 경계, stability, conservation, approximation order 및 실제 solver 평가. 어느 것도 모델의 현실성 자체를 보장하지 않는다.

산술 예: 1D 상수 D의 순수 diffusion, uniform Δx, explicit standard centered space/forward time scheme의 일반적인 stability 조건 r=DΔt/(Δx²)≤1/2. Δx 절반이면 같은 조건의 허용 Δt는 1/4. 다른 차원/경계/반응·advection·implicit solver에는 다른 제한. 수치 비용이 급격히 증가하는 이유 및 coarse graining의 필요성 예시.

공간모델은 Microscopy의 실제 영상이 생성하는 PSF/광학 noise 모델과 다르다. PDE의 실제 농도장과 영상에서 segmentation된 intensity를 동일 상태로 간주하면 안 된다.

## 4. 이산 확률적 동역학: CTMC, CME 및 SSA

상태 X(t)∈N^n, 사건 j의 전이 벡터 ν_j, propensity a_j(x)≥0를 정의. 적절한 Markov jump assumption, 측정 시간 동안의 rate 및 상태가 정의된 반응 모델에서 확률 p(x,t)는 chemical master equation:
dp(x,t)/dt = Σ_j[a_j(x−ν_j)p(x−ν_j,t)−a_j(x)p(x,t)] (허용되지 않는 상태의 항 0).

Gillespie direct method의 개념: 상태 x에서 time-homogeneous propensities 및 총 a0=Σ a_j. a0>0이면 다음 사건까지의 시간은 Exp(a0), 사건 종류 j는 확률 a_j/a0. 사건 간 propensity가 일정한 조건에서 해당 Markov jump model의 경로를 정확 분포로 표본화하는 알고리즘이다. "exact"는 이 수학적 모델을 뜻하며 현실 반응·측정·pseudo-random·floating point까지 정확하다는 뜻이 아니다. time-dependent input, 공간 확산, 메모리, 지연, nonexplosive condition 등 추가 평가. a0=0의 흡수 상태도 외부 입력이 새 propensity를 만들 수 있는 경우는 다른 처리.

가상 예: 서로 배타적인 두 사건의 propensity=2,3 time^-1이면 총 5, 다음 사건 평균 대기시간 0.2 time, 첫 사건 선택확률 0.4, 둘째 0.6. 실제 화학종·kinetic constant 설정 아님. 사건 횟수의 평활한 평균은 개별 sample 경로를 대신할 수 없다.

모형 간 관계: 큰 집단·적절한 스케일 극한과 조건에서 결정론 ODE 근사가 정당해질 수 있지만 일반 비선형 propensity에서 E[a(X)] = a(E[X])가 성립하지 않는다. 모멘트 closure/linear noise approximation/chemical Langevin은 각각 근사 가정이 다르다.
- tau-leaping: 한 짧은 구간에서 rates를 근사하고 사건을 묶어 계산; 음수 개수·빠른 변화·희귀 사건 등 정확성 검토.
- 확산근사/SDE: 반응 사건 수가 충분하면 연속화가 유용할 수 있으나 낮은 copy·absorbing boundary·rare transition에 제약.
- 공간 stochastic model: well-mixed를 버릴 때 voxel RDME 또는 particle-based 표현 등의 후보, 해상도에 따른 물리적 의미와 rate 변환·boundary 검토.

## 5. 확률미분방정식(SDE)

Itô 형태 dX=f(X,t)dt+G(X,t)dW_t. drift와 diffusion, Brownian increments의 공분산·해석 규약(Itô/Stratonovich), 초기·경계, noise의 물리적 근거를 명시한다. Euler–Maruyama 등 계산법의 strong error(같은 noise 경로에 대한 정확도) 및 weak error(관심 기대값의 정확도)는 다른 목표다. 경계의 양수/정수 제약을 일반 EM이 보장하지 않음. additive noise를 임의로 넣어 현실적 분포라고 가정하지 않는다.

단순 dX=μdt+σdW_t에서 고정 X0일 때 X_t~N(X0+μt,σ²t)임은 constant coefficient 및 Brownian assumption의 특수 결과. 모든 생물 과정의 정규분포를 뜻하지 않음. OU, nonlinear multiplicative, reflecting/absorbing boundary, jump process의 분포는 달라질 수 있다.

## 6. 원자 및 전자 스케일

### 6.1 Molecular Dynamics(MD)

고전 MD는 보통 m_i d²r_i/dt²=−∇_i U(r;θ_FF), 초기 구조·속도, 주기 경계·용매·thermostat/barostat 등의 조건을 지정하고 적분한다. force field는 모델 화학, 전하/결합/비결합과 적용범위의 가정이다. geometry/parameters와 trajectory는 각각 입력과 계산 결과. time step 및 constraint/ensemble, 초기조건, 평형과 생산 sampling, correlation 및 effective sample size를 검토한다.

평형 ensemble 평균과 동력학적 경로·전이속도는 다른 관심량. 적절한 ensemble·sampling 조건에서 trajectory averaging이 ensemble expectation에 대한 평가에 도움이 될 수 있으나, 긴 trajectory가 자동 ergodicity/충분한 sampling을 보장하지 않는다. MD에서 힘이 잘 계산되어도 force field나 sampling이 모델 외 반응·전자 상태 변화·장시간 생물 현상의 예측을 보장하지 못한다. docking score나 MD 안정성 만으로 실제 결합 친화도·활성·원인을 확정하지 않는다.

구조 변경-가설 연결: allosteric state의 population/relative geometry 등 후보 observable을 모델에서 비교할 수 있지만 실제 특정 단백질 구조·용매·thermodynamic condition과 parameterization 미확보. 해당 구조 변화가 기억 또는 인지의 보편적 저장 메커니즘이라는 증거를 이 방법론에서 도출하지 않는다.

### 6.2 양자화학/quantum model

특정 비상대론적 고정 Hamiltonian에서 time evolution iℏ∂ψ/∂t=Hψ; stationary Hψ=Eψ. 전자구조에서 Born–Oppenheimer, wavefunction/density-functional methods, basis, functional approximation·환경 등의 선택이 계산 대상과 오차를 바꾼다. QM/MM은 일부 영역을 quantum, 나머지를 classical model로 처리하는 다중 모델의 한 사례. 계산된 energy·structure의 의미와 실측 NMR·분광의 관측 연산 및 환경 조건 분리. 모든 생물학을 양자 수준으로 직접 계산하는 것이 실용적/필요하다는 주장 금지. 특정 화학종·반응계·전자 구조 계산 없음.

## 7. 규칙·집단·제약 모델

- **Agent-based model (ABM)**: agent 상태 s_i, local interactions, environment, update/clock/order, stochasticity, population statistics를 정의. 개별 규칙의 차이가 collective behavior에 영향을 줄 수 있다. 서로 다른 규칙이 같은 aggregate pattern을 만들 수도 있다. synchronization vs asynchronous, collision resolution 및 interpolation이 결과에 미치는 영향; micro and macro empirical calibration. ODD 보고 틀의 개념(overview/design concepts/details)과 연결.
- **Graph / Boolean / rule-based model**: 노드·edge·state·규칙을 명시. Boolean logical sign이 연속 rate/actual interaction strength를 뜻하지 않는다. update policy·initial states·multiple attractors·숨은 상태·time interpretation·rule alternatives.
- **Flux Balance Analysis (FBA)**: 대사 플럭스 v에 대하여 S v=0, bounds ℓ≤v≤u 및 max cᵀv 등. 제약·정상상태와 objective·용도에 조건부 feasible/optimal flux; parameter bounds는 근거 필요. flux variability analysis 등으로 복수 최적해 및 가능한 범위 평가. 실제 세포 objective가 주어진 c와 일치하거나 time-dependent dynamics가 알려진 것이 아님.
- **Surrogate / reduced model**: Gaussian process, polynomial approximant, low-order projection, learned model 등. 원모델의 비싼 evaluation을 근사하거나 관측에 특화할 수 있음. training domain, constraint/units, held-out full model runs 및 independent reality, OOD detection, approximation error가 원모델 discrepancy와 별개. 
- **Hybrid / multiscale**: 이산 사건과 연속 flux, agent/PDE 또는 분자/연속장 연계. 축약이 보존해야 할 변수/관측 목적을 먼저 정한다. 하나의 보편적 작동법이라는 가설을 증명하지 않음.

## 8. 선택 및 비교의 규칙

연구 목적/observable → 상태 representation(연속/정수/agent/공간/입자) → 시간·공간 스케일과 실제 계측 해상도 → 필요한 stochasticity 및 constraints → 후보 model families → 식별 가능한 parameters/근거 → solver 및 uncertainty plan → 유효 범위와 비용·검증.

단순모델을 우선 고려하되 실제 필요한 구조/목적/오류에 맞추어 확장한다. 해석 가능한 작은 모형은 근사 오차를 낼 수 있고 복잡한 모형은 모수 미식별·계산·검증 비용을 늘린다. 두 모델이 동일 관측 예측이면 더 상세한 모델의 임의 선택이 과학적 판별은 아니다. M04 자료 후보에 실제 기법·sample·detector 모델과 independent measurements를 확보한 후 검증.

## 9. 출처 근거 및 한계
- [COPASI deterministic interpretation](https://copasi.org/Support/User_Manual/The_Model_in_COPASI/Deterministic_Interpretation_of_the_Model/), [time-course methods](https://copasi.org/Support/User_Manual/Methods/Time_Course_Calculation/): 반응망 ODE/확률·hybrid 모델과 기능 설명.
- [SciPy solve_ivp](https://docs.scipy.org/doc/scipy/reference/generated/scipy.integrate.solve_ivp.html), [SUNDIALS CVODE](https://computing.llnl.gov/projects/sundials/cvode): stiff/nonstiff ODE solver의 공적 문서 확인. DAE는 SUNDIALS IDA 자료의 공개 발췌 참고.
- [FEniCSx mixed Poisson demo](https://docs.fenicsproject.org/dolfinx/main/cpp/demos/demo_mixed_poisson.html): finite element PDE 도구의 예. 설치/실행 없음.
- Gillespie (1977), [Exact stochastic simulation of coupled chemical reactions](https://doi.org/10.1021/j100540a008); [network-based/free stochastic simulation review](https://pmc.ncbi.nlm.nih.gov/articles/PMC6013266/): 원논문 서지·CME 및 stochastic algorithms 관련 공개 발췌 확인.
- [GROMACS MD introduction](https://manual.gromacs.org/2019.5/reference-manual/introduction.html), [OpenMM guide](https://docs.openmm.org/latest/userguide/application/02_running_sims.html): Newtonian equations, force fields, ensemble-related 조건 관련 공개 설명. 실제 제품 적용/버전 기능의 종합 시험 아님.
- Grimm et al. (2020), [ODD protocol update](https://pubs.usgs.gov/publication/70209554): 규칙 모델의 기술·복제 보고 기준 서지 및 공개 발췌.
- 수학 공식은 표준 조건부 모델의 직접 요약/산술이다. SDE/QM/FBA의 상세 교과 증명·방법별 원문·적용성은 별도 심화 검토. 어떤 수치해도 실제 구동하지 않았으며 계열의 완결성 및 실측 예측 성능을 검증하지 않았다.

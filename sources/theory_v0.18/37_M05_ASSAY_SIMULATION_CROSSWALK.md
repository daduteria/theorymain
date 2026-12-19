# M05-04 — M04 실험 기법 9종과 모델·시뮬레이션 간 대응 v0.1

- ID: AT-SIM-ASSAY / 2026-12-19 KST
- 지위: 설계·관측·계산 연결 이론 및 가상 산술 예시. 실제 assay 실측 자료의 다운로드·모수 피팅·분포 검정·수치 시뮬레이터 실행 미수행.
- 참조: [23 M04 지도](23_M04_ASSAY_KNOWLEDGE_MAP.md), [33 총괄](33_M05_SIMULATION_THEORY_MAP.md), [34 기전](34_M05_MECHANISTIC_MODEL_FAMILIES.md), [35 계측/통계](35_M05_OBSERVATION_STATISTICAL_SIMULATION.md), [36 VVUQ](36_M05_SIMULATOR_VVUQ_AND_EXCHANGE.md).

## 1. 대응 원칙

무조건 가장 상세한 분자 동역학을 계산할 필요는 없다. 관측 및 가설 판별의 관심량에 충분한 해상도와 검증 가능한 모형을 선택해야 한다. 어떤 모델은 분석법 자체(예: PCR amplification), 어떤 모델은 시료의 기전(예: 분자량 변화), 어떤 모델은 계측 신호와 오류를 생성한다. 측정 모형을 시료의 원래 생물 기전으로 오인하지 않는다. 아래의 분포들은 후보이며 실제 자료에서 성립을 확인해야 한다.

| 기법/원문 | 시료/계측의 전방 모델 후보 | 가상 자료의 층 | 필요한 실측 근거/검증 |
|---|---|---|---|
| [ELISA](24_M04_ELISA.md) | target 농도·binding·epitope availability·효소 신호, empirical 4PL/5PL 또는 반응망/ODE | plate·well·blank·curve; 이분산/배치/포화 | standard·blank·matrix·recovery·희석/검량 범위, 독립 샘플, epitope와 농도의 판별 |
| [Western blot](25_M04_WESTERN_BLOT.md) | 분자량 분포·분리/transfer·항체 인식·광학/이미징 response | lane/band/image background·노출·정규화, intra-blot dependency | 참조밴드·순도·transfer·선형 영역·항체 선택성, blot 간 독립 반복 |
| [qPCR](26_M04_QPCR.md) | 초기 template·효율·증폭곡선·threshold/Cq; exponential 일부 구간 근사 | copy variability·Cq censoring·baseline·efficiency/batch | standard curve·efficiency·inhibition·specificity·검출 한계, 시료 간 반복 |
| [dPCR](27_M04_DPCR.md) | partition occupancy와 detection; ideal Poisson/Binomial | partition binary positives·volume variability·false calls·rain | volume distribution·threshold·false positive/negative와 reference·독립 시료 |
| [Flow](28_M04_FLOW_CYTOMETRY.md) | population mixture·채널 밝기·spectral spillover·sensor/event selection | 다채널 fluorescence·shot/detector noise·cell hierarchy·gating | instrument QC·single-stain·compensation/unmixing·viability/gate·독립 donor |
| [LC-MS](29_M04_LC_MS.md) | chromatography·ionization response·mass spectrum·feature/ID mapping | peak shape·mass error·intensity·missingness·ID error | authentic standard/QC·matrix effects·RT/mass calibration·FDR·batch |
| [NMR](30_M04_NMR.md) | spin response 및 FID·Fourier transform; complex damped modes의 근사 | spectral overlap·phase/baseline·complex noise·relaxation | reference·field/instrument·acquisition·SNR·relaxation/quantitative conditions |
| [Microscopy](31_M04_MICROSCOPY.md) | object distribution·PSF convolution·pixel/voxel acquisition·segmentation | spatial dependence·photon/read noise·sampling·tracking | measured PSF·dark/flat field·label/control·segmentation validation·field/cell cluster |
| [Sequencing](32_M04_SEQUENCING.md) | molecule abundance·library/coverage·mapping 및 count model | read/barcode/count·bias·library size, NB GLM 등 | spike-in/QC·batch·mapping/normalization 가정·replicate/cell/donor 구조·dispersion |

## 2. 기법별 대표 계산 모형과 실패 경계

- ELISA: 선형 반응 범위에서 y=a c e+b+ε (농도 c, 가용성 e, background b)라면 y가 같아도 c,e가 서로 다를 수 있다. 실제 신호가 포화하면 역추정 불확도가 더욱 달라진다. curve shape·검량·epitope 상태의 독립 측정이 필요.
- WB: image signal은 target abundance, transfer fraction, recognition efficiency, exposure-dependent response 등 합성. band intensity 하나로 전체 원인을 분리하지 않는다. normalization 자체가 생물 처리 영향을 받는지 확인.
- qPCR: 이상적인 지수구간 N_j=N_0(1+E)^j, threshold H까지 Cq=(log H−log N_0)/log(1+E). E를 동일하다고 가정할 수 있는 조건이 따로 존재한다. baseline·inhibition·plateau·template 확률 변동·non-detect는 이 단식의 경계 밖.
- dPCR: 독립 equal volume partitions에 표적이 무작위 배치되어 λ mean copies/partition이면 p=1−exp(−λ), K~Bin(n,p). 이상적 λ=-log(1-K/n) (K<n). 모두 양성일 때 단순 MLE가 무한대로 접근. 액적별 체적·clustering·오검출·독립성의 영향 반영.
- Flow: 제한적 linear detector 모델 y=A s+b+ε와 세포별 잠재 혼합을 연결. A가 ill-conditioned하거나 nonlinearity/selection이면 복원 및 gate 오차가 커질 수 있다. event 수 ≠ 독립 생물 표본 수.
- LC-MS: intensity가 abundance×response factor라면 보정 없는 절대량 해석에는 제약. drift·ion suppression·peak overlap와 정량오차·identification FDR·missingness를 분리한다.
- NMR: 단순 FID (s(t)=\sum_k A_k e^{-t/T_{2,k}^{*}} e^{i(\omega_k t+\phi_k)}+\epsilon(t)), t≥0, mode approximation. Fourier 변환으로 frequency 영역 표현을 얻지만 겹침·relaxation·phase·windowing은 원 신호 해석에 영향을 미친다. nuclear spin resonance의 계측 모형은 생물 인지의 핵공명 정보처리 가설을 입증하지 않는다.
- Microscopy: 광학 영상 (I ≈ PSF * object + background + noise)는 선형 shift-invariant approximation. 광자-counting과 detector read noise·label variability를 조건별로 고려. PSF/공간 제한으로 고주파 정보가 비식별될 수 있음.
- Sequencing: μ_{gj}=s_j q_{gj}와 Var(Y)=μ+αμ² 같은 NB count model은 특정 관측/분석의 후보. composition bias, dropout, mapping, donor hierarchy 등을 별도 고려. read 수 증가는 생물학적 replicate 증가가 아니다.

## 3. 경쟁 가설의 가상 분석 예시: 구조가 설계의 방향을 만드는 이유

M03의 선형 ELISA 신호 예시와 연결. **임의의 무차원 수치를 넣은 해석적 계산**이며 실제 ELISA나 환자·시료 데이터와 관계 없다.

경쟁 가설 H1: c=0.5,e=1 (농도 감소), H2: c=1,e=0.5 (가용성 감소). 단순 y=c e+ε, 공통 σ와 동일 background를 가정. 두 평균 y=0.5, 분포가 동일하면 y의 반복 수를 늘려도 두 후보를 판별할 수 없다. 다른 정보가 없는 동일 사전 확률에서는 y로만 선택할 때 평균 오분류 위험이 0.5이다.

새로운 관측 z=c+η (독립 농도 표지로 가정), η~N(0,σ_z²), 동일 사전확률과 동일 오분류 비용. H1/H2의 z 평균은 각각 0.5/1, 공통 분산. 최적 임계값은 0.75.
- σ_z=0.1이면 각 조건부 오분류(대칭) Φ(−0.25/0.1)=Φ(−2.5)≈0.00621 (0.62%).
- σ_z=0.2이면 Φ(−1.25)≈0.10565 (10.56%).
- prior, 비용, noise, 제3의 가설, e와 z의 cross-sensitivity, shared bias나 correlated errors가 다르면 임계값 또는 실제 오류가 달라진다.

여기서 얻는 것은 '조건부로 제안된 새로운 관측이 후보를 가를 수 있다'는 수학적 판단이다. 실제 농도에 독립적으로 민감하고 가용성 영향이 없는 z가 존재하는지, 그 σ와 오류 모델이 참인지는 별개. 실제 orthogonal assay의 validation과 별도 표본에서 시험해야 한다. 정확한 모델을 이미 알고 있다는 전제로 가상 판별율이 좋아질 수 있으므로 가상 결과를 실제 성능으로 기록하면 안 된다.

## 4. M04 미해결 자료와 M06 요구사항

23에서 확인한 데이터 후보 FR-FCM-Z8P9 (FlowRepository), PXD001819 (PRIDE), BBBC006, BBBC022 (BBBC), GSE52778 (GEO)는 저장소 메타데이터 또는 ID 확인 단계다. 원자료·메타데이터·조건·권리·replicate structure를 분석하지 않았다. 서로 다른 실험에 공통 generative distribution, real effect size가 존재한다고 단정하지 않는다.

가상 실험에 필요한 최소 입력 후보:
- 관심량·sample unit/cluster/controls/intervention; 후보 H의 구조/전이와 서로 다르게 예측하는 관측량.
- 계측의 raw signal/processing/calibration·valid range 및 covariance; calibration용과 validation용의 독립적인 실측 자료.
- 실제 parameter/range 또는 미상 표기; competing mechanism, process divergence와 selection.
- verified solver/기전 모형/교환 규약/관측 모형, seed와 설정; 명시된 분석·실패·비용/검정력 범위.
- 목적별 비교 기준과 독립 평가, uncertainty 및 실제 반증/보류 기준.

기법별 원문 24–32의 자료/출처를 참조한다. 본 문서는 그 가정과 M05의 수학적 계열을 연결하는 작업 지도이며 새 empirical evidence를 더하지 않는다.

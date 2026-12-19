# M04 — 현대 실험 기법의 관측 구조와 데이터 생성 이론 v0.1

- 연구 ID: AT-M04 / 2026-12-19 (KST)
- 지위: 기법 지식의 1차 편입 연구; 대표 9종 독립 카드 및 공통 비교 지도.
- 선행: [19 방법론 편입](19_EXPERIMENT_STATISTICS_SIMULATION_FOUNDATION.md), [20 계측·보정](20_MEASUREMENT_CALIBRATION_AND_METROLOGICAL_TRUST.md), [21 통계적 보장](21_PROBABILITY_STATISTICAL_INFERENCE_AND_TRUST.md), [22 실험계획법](22_MODERN_EXPERIMENTAL_DESIGN_AND_IDENTIFICATION.md).
- 연결: [01 구조](01_STRUCTURE_SCHEMA.md), [02 동적 구조](02_DYNAMIC_SCHEMA.md), [03 결합](03_COMPOSITION_PROTOCOL.md), [04 실험](04_EXPERIMENT_PROTOCOL.md), [05 검증](05_VERIFICATION_PROTOCOL.md), [12 관측 연산](12_OBSERVATION_MEASUREMENT_UNCERTAINTY.md), [13 가정·보증](13_ASSUME_GUARANTEE_COMPOSITION.md), [14 후보 생성](14_REVERSE_SEARCH_HYPOTHESIS_GENERATION.md), [16 정보 선택](16_INFORMATION_SELECTION_AND_PURPOSE.md), [17 통합](17_INTEGRATED_THEORY_AND_META_HYPOTHESES.md), [18 주장 색인](18_CLAIM_REGISTER_R06.md).
- 이번 단계의 범위: 널리 쓰이는 대표 기법 9종에 대해 공개 문헌/보고 기준/저장소 메타데이터와 표준 수학 모델을 조사. 실제 데이터 다운로드·분포 적합·모수 추정·실험/시뮬레이션 실행 및 기존 코드 연동은 하지 않았다. 카드 내 수치는 가정한 모형의 산술이다. 생물학적 조작법·장비 세팅·위험 수치에 대한 실행 레시피가 아니다.

## 0. 왜 개별 기법을 연구하는가

M00의 공통 수용 기준과 M01–03에서 정리한 관측, 통계 보장, 실험계획은 각각의 기법에 입력할 내용 없는 빈 틀일 수 있다. 실제 실험 기법에서 원상태가 어떤 물리·화학적 변환을 거쳐 기록되고, 무엇이 손실·왜곡되며, 어떤 조건에서 정량·판별의 근거가 되는지 조사해야 한다.

> 실험법은 물리적 세계에서 특정 정보만을 선택하고 변환하여 저장·비교 가능한 표현을 얻는 관측 연산의 결합이다. 하지만 이 가설적 기능 표현이 모든 실험의 최소 완결 구조 또는 새로운 물리 법칙은 아니다.

시료의 상태, 물리적 신호, 관측된 자료, 통계적 해석 및 실제 주장 간 대응을 보존한다. 동일한 분자/생물 상태를 서로 다른 방법으로 관측할 수 있고, 동일한 관측 정보로 여러 원상태를 설명할 수도 있다. 정규분포를 원래부터 가정하지 않는다. 데이터 형태와 생성 원인, 오차의 수준 및 추론 대상에 맞춰 분포를 연구한다.

## 1. 편입 목록 및 선택 이유

대상 9개는 이전 M03 후속에서 제시한 분자 인식/단백질, 핵산, 세포, 분리/분광, 공간, 서열 관측을 구체화한 임시 선정이다. 생명과학 실험 전수 목록 및 우선순위의 과학적 최적성을 주장하지 않는다. 특정 사업 구현의 성능까지 보장하지 않는다.

| 카드 | 기법 | 우선 관측 | 자료 모양 |
|---|---|---|---|
| [24_M04_ELISA.md](24_M04_ELISA.md) | ELISA | 면역 인식/반응 | plate well 신호, 검량·QC |
| [25_M04_WESTERN_BLOT.md](25_M04_WESTERN_BLOT.md) | Western blot | 크기 분리 및 인식 | 이미지·밴드 위치·강도 |
| [26_M04_QPCR.md](26_M04_QPCR.md) | qPCR/RT-qPCR | 주기별 증폭 | fluorescence×cycle, Cq |
| [27_M04_DPCR.md](27_M04_DPCR.md) | dPCR | 분할점유와 검출 | partition amplitude, 이진 count |
| [28_M04_FLOW_CYTOMETRY.md](28_M04_FLOW_CYTOMETRY.md) | Flow cytometry | 개별 입자 다변량 광학 특성 | event×channel FCS, gate |
| [29_M04_LC_MS.md](29_M04_LC_MS.md) | LC-MS(/MS) | 시간/질량대전하비·파편 | spectra, RT-feature, ID·정량 |
| [30_M04_NMR.md](30_M04_NMR.md) | NMR | 핵스핀 공명/화학환경 | complex FID, spectrum, assignment |
| [31_M04_MICROSCOPY.md](31_M04_MICROSCOPY.md) | 광학/형광 Microscopy | 공간·형태·시간 | pixel/voxel/time, object labels |
| [32_M04_SEQUENCING.md](32_M04_SEQUENCING.md) | Sequencing (bulk RNA-seq 대표) | base calling 및 feature count | reads, mapping, count matrix |

향후 범위 확장 후보: SPR/BLI(결합 동역학), fluorescence spectroscopy/FRET(거리/환경), HPLC·분광(흡광/진동), functional assays, electrophysiology, single-cell/spatial, cryo-EM, enzyme kinetics 등. 새 기법을 기존 원리 그룹에 끼워 맞추는 것이 아니라 실제 생성 모델 및 추론 목적에서 분해한다.

## 2. 공통 관측 연산의 기능적 후보군

분리·결합·신호 변환·검출 같은 기능을 모티프 후보로 연구할 수 있다. 기존 13의 기능 및 20의 계측 연쇄와 연결한다. 자연의 물리 메커니즘이 이러한 구분과 정확히 일대일로 대응하거나 독립이라고 가정하지 않는다.

| ID | 기능적 후보 | 예 | 반드시 구분할 것 |
|---|---|---|---|
| AT-M04-F01 | 선택·분리 | LC, 전기영동, sampling/gate | 실물 분리와 분석 단계의 정보 선택 |
| AT-M04-F02 | 분자 인식 | antibody/target, 표지 | 관측 특이성과 대상의 물리적 기능 |
| AT-M04-F03 | 증폭 | 핵산 증폭, 효소 기반 reporter 반응 | 분자의 증폭과 검출 신호 증폭 |
| AT-M04-F04 | 분할·개별화 | dPCR partition, flow events, segmentation | 실제 독립 단위와 관측 event/추정 object |
| AT-M04-F05 | 물리 정보의 신호 변환 | 광학, 이온·질량, 자기공명 | 자연 상태와 sensor response |
| AT-M04-F06 | 검출·디지털화 | detector sampling/count 및 digitization | 검출 경계, clipping, 양자화, background |
| AT-M04-F07 | 표현 변환 | calibration, FT, mapping, alignment | invertible transform, noninvertible compression, estimation |
| AT-M04-F08 | 집계·비교·추론 | gate count, peak area, count matrix, model | 데이터 생성 모형·독립성·선택·주장 상한 |

물리적 저장 및 처리 양식의 원형에 관한 사용자의 초기 신경·생물학적 가설과 관련해 이 목록은 **관측 시스템의 분석적 기능 원형**이다. 진화학적 원형·뇌 구조의 직접 근거나 실제 생물 정보저장의 전체 분류가 아니다. 기능의 결합 논리·가정·공유 변수 및 누락된 경로를 각 카드에서 따로 다룬다.

## 3. 관측자 관점의 공통 데이터 생성 표현

작업 표기: X0(목표 상태) → P1(시료 준비/선택) → S(X1;φ)(분리·인식·증폭·물리변환) → R(S;ω)(검출기·노이즈) → D(디지털 자료) → T(D;η)(전처리·보정/feature) → I(T;M)(관심량·추정 및 검정) → C(과학적 주장).

각 관계의 모수/오차·계약 및 접근 가능한 원자료가 다르다. 일부 변환은 물리적 상태를 바꾸고, 일부는 기록의 표현만 바꾸며, 일부는 원자료에서 정보 일부를 선택한다. 위 순서 역시 모든 기법에 일렬로 적용될 필요가 없다. feedback, 반복, 병렬 검출, 현미경 시간 변화 등이 설계에 포함될 수 있다.

- 구조 스키마: 대상/장치/단위/관측 상태/관계와 범위를 지정.
- 동적 스키마: 상태 전이·변환·시간·조건·측정 연산, 모수 및 오류.
- 실험 프로토콜: 계획과 실행의 조작·배정·대조·관측 및 일탈.
- 통계 계약: 분포, 독립 단위, estimator, 가정, 조건부 보증.
- 증거 스키마: 원자료·처리 계보·claim·가정 근거·한계·독립 검증.

각 카드의 forward model은 작업 모델이고 완전한 기전식을 뜻하지 않는다. 관측에서 원상태를 추정하려면 12의 식별성 및 22의 설계 판별 검토가 필요하다.

## 4. 데이터 분포의 비교와 정규성의 의미

| 기법 | 생성 과정의 대표 특성 | 후보 분포/모형 | 반드시 별도 표시 |
|---|---|---|---|
| ELISA | 비선형 검량·농도별 변동 | Gaussian residual 특수조건, 이분산/양수 skew | 검량·LOQ·matrix·독립 단위 |
| WB | pixel→ROI→reference ratio | photon/noise, lognormal·ratio/계층 | exposure·reference uncertainty·crop |
| qPCR | 증폭의 주기·threshold | curve residual, Cq continuous/검열, 저분자 count | efficiency·RT·non-detect |
| dPCR | 분자 점유 및 endpoint class | Poisson occupancy, Bernoulli/Binomial | volume·class 오류·경계 및 독립성 |
| Flow | mixture of event states | mixture·multivariate, binomial/multinomial·hierarchical | gating·compensation·denominator |
| LC-MS | 연속 feature/ID score 및 선택 | log intensity·heteroscedastic·missing model | drift·ionization·ID 및 차이 FDR 구분 |
| NMR | complex time signal 및 FT | 조건부 complex Gaussian, magnitude Rayleigh/Rician | transform covariance 및 overlap |
| Microscopy | 공간 photon/pixel and segmentation | Poisson-Gaussian·space dependence·count mixtures | PSF·focus·field hierarchy |
| RNA-seq | feature counts 및 library sampling | multinomial/Poisson 이상화, NB GLM | depth·composition·dispersion |

분포의 층: (1) 실제 상태의 biological variability (2) 관측오차 (3) 통계량의 표집분포 (4) 추정/모수 불확실성 (5) 미래 관측 예측분포. 21 §2를 보존. 분포 표는 모델 후보이고 자료에서 이미 확인했다는 사실이 아니다. 같은 기법이라도 기기·sample·전처리·목적의 변경으로 적합한 분포/오차 모델이 달라진다.

## 5. 데이터의 실제 확보 지위

| 근거 지위 | 의미 | M04 상태 |
|---|---|---|
| E0 작업 모델 | 정리나 가상의 산술 및 후보 가정 | 9개 카드에 명시 |
| E1 문헌 설명 | 공개 방법/보고 기준의 관련 발췌·메타데이터 | 9개 카드에 출처 기재 |
| E2 실제 자료 후보 | 공개 저장소/논문 등의 존재 및 설명 확인 | 아래 표 |
| E3 원데이터 확보·독립 단위 확인 | 실제 파일·metadata·버전·license 및 처리 과정 확보 | 미수행 |
| E4 실제 분포/모델 적용 및 검증 | raw/derived residual, 독립 validation, uncertainty | 미수행 |
| E5 실제 연구 결론 | 정당한 설계와 독립 증거로 목표 가설의 범위 평가 | 미수행 |

이는 이번 회차에서 확인한 근거 상태의 표기이지 일반적인 단일 신뢰도 서열이 아니다. 문헌의 방법 지식과 자료의 실제 적용 타당성을 분리한다. E1의 정리가 E3–E5를 간주하도록 하지 않는다.

| 기법 | 자료 확인 위치 | 이번 확인과 남은 조건 |
|---|---|---|
| ELISA | [Assay Guidance Manual](https://www.ncbi.nlm.nih.gov/books/NBK92434/?report=printable) | 공개 연구/검량 사례의 설명, raw reader 및 calibration/QC 미확보 |
| WB | [정량 방법 연구](https://link.springer.com/article/10.1007/s12033-013-9672-6) | 논문 정보, uncropped 원영상·ROI 등 재사용 자료 미확보 |
| qPCR | [RDML](https://rdml.org/) | 데이터 형식/교환 구조 확인, 특정 실제 raw dataset 미식별 |
| dPCR | [dMIQE2020](https://academic.oup.com/clinchem/article/66/8/1012/5880117) | 방법·분포 조건 확인, 원 분할 amplitude/volume 및 독립 데이터 미확보 |
| Flow | [FR-FCM-Z8P9](https://flowrepository.org/id/FR-FCM-Z8P9) | 공개 데이터셋 설명 확인, 원 FCS·주석·sample map 미확보 |
| LC-MS | [PXD001819](https://www.ebi.ac.uk/pride/archive/projects/PXD001819) | 실제 yeast-UPS1 표준 정량 사례 설명 확인, 파일 미확보 |
| NMR | [BMRB](https://bmrb.io/bmrb/) | 공개 저장소 범주 확인, 특정 entry/원 FID/assignment 완전성 미확인 |
| Microscopy | [BBBC006](https://bbbc.broadinstitute.org/BBBC006)·[BBBC022](https://bbbc.broadinstitute.org/BBBC022) | 이미지·counts/metadata의 설명 확인, 파일 미확보 |
| RNA-seq | [GSE52778](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE52778) | 실제 연구 accession/설명 확인; raw/processed·pairing·count 미확보 |

총 5개의 개별 accession/데이터셋 ID(FR-FCM-Z8P9, PXD001819, BBBC006, BBBC022, GSE52778)와 저장소/문헌·형식 후보를 구분했다. 모두 다운로드·사용권·완전성·기준선 적합성·분포 미검증. 사용자 대상 사업의 특정 assay에 대한 자료는 아직 아니다.

## 6. 통합 편입 검토 항목 AT-M04-C01–12

| ID | 의미 | 검토 오류 |
|---|---|---|
| AT-M04-C01 | 질문·관심 상태·정량/정성/기전 목표 | 측정된 것과 알고 싶은 것 등치 |
| AT-M04-C02 | 물리/화학적 변환과 기능 구성·제약 | 표지·분리·신호를 자연의 전체 상태로 간주 |
| AT-M04-C03 | 실험 단위·배정 및 관측 단위/계층 | pseudo-replication |
| AT-M04-C04 | 원자료 포맷·단위·변환과 metadata | processed result만으로 새 분석 완전 재현을 가정 |
| AT-M04-C05 | 검량·참조·선택성·동적 범위·검출과 정량 | placeholder·검출 0과 값 0 혼동 |
| AT-M04-C06 | 원상태/관측/통계량/모수/예측 분포 및 상관 | 임의 정규·독립 가정 |
| AT-M04-C07 | 추정량·검정·다중성·정확/근사 및 실패 조건 | 계산·유의성의 자동 과학 승인 |
| AT-M04-C08 | 실험계획·배치·대조·실제 실행/일탈 | 모델상 조작과 실제 수행 동일화 |
| AT-M04-C09 | 경쟁 예측·식별성·대안 관측 및 범위 | 같은 관측이 동일 원인을 보장한다는 추론 |
| AT-M04-C10 | 모의 입력 모수/오차의 근거와 검증 가능성 | 모델 파라미터 임의 보충·모의 증거의 승격 |
| AT-M04-C11 | 버전·원자료/처리/검증 근거의 추적성 | 기기/기법/목적 변경 후 자동 승계 |
| AT-M04-C12 | 실제 자료 확보 수준·검증 목적·제약·보류 판단 | 문헌의 가정과 현 자료의 empirical truth 혼동 |

이는 19의 AT-MTH-C01–12에 대응한 카드 점검표이며 기존 기준의 완결성이나 경험 효능을 입증하는 독립 정리가 아니다. 9개 카드에서 각 항목을 해당되는 범위와 미확보를 구별해 제시했다. 기존 235 원문 ID 및 MH01–08에 소급 합산하지 않는다.

## 7. 결합된 관측과 구조화된 정보 저장

| 경쟁 설명 | 단일 기법의 정보 상한 | 독립 관측의 후보와 검증 조건 |
|---|---|---|
| 표적량 감소 vs epitope 인식 변화 | ELISA 신호만으로 미분리 | WB의 위치/양 정보 또는 LC-MS의 별도 peptide 정보; 동일 대상·교정·공유오차 검토 |
| transcript 변화 vs protein 변화 | qPCR/RNA-seq의 핵산 정보 | 항체 또는 LC-MS 단백질 정량; cell type·시간·시료 correspondence |
| 비율 변화 vs 절대 수 변화 | flow gate fraction | 별도 total count 및 모집단 정의; denominator와 sampling 확인 |
| bulk 변화 vs 집단 구성 변화 | bulk RNA/protein 관측 | 개별 세포·공간 관측; marker·대표성·sample pairing |
| 관측 동일 vs 분자구조/환경 차이 | 단일 질량/epitope/signal은 비식별 가능 | NMR의 구조·환경 제약, MS/MS fragment 등; 후보 공간·동일 시료 및 독립 오차 |
| 공간적 공위치 vs 직접 결합 | microscopy overlap | 별도 결합/거리/기능 실험; 분해능·표지 특이성 검토 |

새 기법을 하나 더 추가한다고 증거가 자동으로 독립적이거나 가설 판별 가능성이 증가하는 것은 아니다. 실제 두 방법이 같은 전처리·sample·calibration·model 가정을 공유하는지 검토. 계측 결과의 단위/관심 대상이 다르면 수치 결합 전에 의미 비교가 필요하다. 13의 계약 결합과 16의 Blackwell/EIG/EVSI를 적용하기 위한 조건.

원자료의 구조화 및 축약도 목적에 종속된다. e.g. dPCR 양성/음성 수는 이상적인 Binomial 모델에서 공통 p의 충분통계량(K)과 N을 제공한다. 하지만 classifier 변경·volume variance·cluster ambiguity를 평가하는 새 질문에는 원 amplitude 자료가 필요할 수 있다. NMR의 complex FID와 완전한 복소 FT는 조건하의 동등 표현에 가까우나 peak table, amplitude magnitude, image의 object mask 등은 다른 정보를 잃는다. 새 목적에서 원자료로 돌아갈 수 있는 버전·참조를 유지. 구조화가 정보 전송·저장 비용을 실제로 줄일지는 총 비용과 정확도 및 누락을 비교해야 한다.

## 8. M05 시뮬레이션에 필요한 공통 층

M05에서는 아래 세 종류의 모형을 결합하되 같다고 취급하지 않는다.

1. **기전/상태 모형:** 생물학적·물리적 변수가 실제 어떠한 상태와 시간 변화를 생성하는가? 반응/전이·초기/경계 및 관심량.
2. **계측 관측 모형:** 그 상태를 어떤 신호·오류·누락·검출 한계로 투영하는가? calibration·response·instrument·공분산.
3. **설계·통계 모형:** 단위·배정·표집·분석 under a given policy가 어떤 결과 및 decision을 생성하는가? 조건부 보장과 실제 타당성.

| 모의 입력 유형 | 예시 | 획득·검증 요건 |
|---|---|---|
| 상태 및 모수 | concentration/state distribution, binding/relaxation/signal coefficients | actual method, literature range and units, sample-specific reference |
| 관측 함수 | 4PL, amplification, occupancy, PSF, mixing, FID, chromatographic response | 사용 영역·모델 오류·independent calibration |
| noise and dependence | shot/read, heteroscedastic, batch/biological, count overdispersion | raw observations, repeat structure, covariance/uncertainty |
| selection & missing | detection/classification, threshold, censoring, feature selection | processing policy/version, error validation |
| execution/design | actual allocation, fields, events, runs, samples, controls | protocol and event records, constraints |
| inference | estimand, fitting, test, uncertainty, error control | M02 contracts, actual independent validation and comparison |

M05 검토에서 fixed model truth의 모의 생성은 코드 확인, 방법의 특정 조건에서의 accuracy/coverage/type I error 등에 유용하다. 실제 세계의 타당성은 원 실험 회수, 독립 calibration/reference, 외부 검증 자료 및 모형 대안에서 확인한다. 모수의 미확보를 임의 확정값으로 바꾸어 “과학적 시뮬레이터”라 부르지 않는다. 합성값은 명시적으로 synthetic으로 유지한다.

## 9. M04 비교 시험 후보 AT04-T01–05 (미실행)

| 시험 | 연구 질문 | 성능 및 반증 조건 |
|---|---|---|
| AT04-T01 | 9개 기법의 입력/관측/결과 층 및 손실 표현이 적절한가? 전문가·기존 보고 표준/자료와 대조 | 누락/오류·잘못된 승인·비용, 기존 방법보다 의미 구별 개선 없으면 범위 축소 |
| AT04-T02 | raw/processed 및 다섯 분포층 분리로 부적절한 정규·독립 가정을 줄이는가? | 실제 자료에서 distribution/model adequacy, coverage 및 valid unit, false rejection 및 false assurance 평가; synthetic과 분리 |
| AT04-T03 | 독립 관측 후보가 경쟁 설명을 실제 판별하는가? | 예상 관측 차이와 계측 오류/대안 설명, 독립 자료; 공통 편향/미식별이 남으면 지위 제한 |
| AT04-T04 | 목적별 축약·참조·변경 이력으로 통계적 보장을 유지하면서 실제 비용이 줄어드는가? | 동일 자원/목적, 자료 provenance, 변경 후 재검증·복구 및 total cost; 데이터 손실/추가 비용 초과 확인 |
| AT04-T05 | 실제 분포·모수·기법별 calibration을 넣어 모의 결과가 실측 독립 자료에서 맞는가? | parameter uncertainty/model discrepancy, prediction/calibration/coverage 및 영역 이탈, domain-specific validation; 합성 적합만으로 경험 주장 금지 |

실제 실험 및 모델 검증·기준선·합격 수치·자원·자료 접근은 미설정. MG0: 각 관측·데이터·실험 단위의 조건부 정의; MG1: 분포 후보·통계/설계 계약 및 미식별 예시; MG2: 모의 입력 후보와 검증 계획만; MG3: 문헌·저장소 후보 및 한계·변경 추적. 이론 초안 완료이지 검토 관문을 실제 통과한 것은 아니다.

## 10. 후속과 미결
- M04는 대표 9개 기법을 1차 선택하여 9개 독립 문서와 공통 지도에 정리했다. 8개 관측 기능 후보·12개 편입 점검 항목·5개 미실행 비교 시험. 이 분류의 최소성·완결성 및 효과 미검증.
- 실제 데이터의 수치/분포는 다섯 accession/data set ID 및 관련 자료 후보를 확인했지만 읽지 않았으므로 아직 적합하거나 정규성을 확인했다고 할 수 없다. 확보 시 독립 unit map/QC/provenance 포함 여부와 실제 접근 조건을 우선 검토.
- M05: 시뮬레이터 유형별 수학적 원리, 검증·타당화·불확실성 전파, 가상 실험 정책, 후보 모형의 오류·검증 및 도구/공개 데이터의 연동 가능성 연구. 실제 구현은 아직 제외. M04 실제 자료의 정량 검증은 미결 항목으로 M05의 선행 입력 또는 별도 데이터 연구가 된다.
- M06: 경쟁 가설의 판별·증거 지위/복수 관측 결합·중복 근거 및 결정 규칙 정립. R07 복귀 시 기존 자산과 대조.
- 이전 00–22 및 원 로드맵의 주장/파일은 보존. 본문이 이전 MH에 독립 실증을 추가하지 않는다.

출처는 개별 카드의 해당 원리·통계·보고 기준·공개 데이터 메타데이터에 붙였다. 문헌 전문의 체계적 리뷰 및 공개 자료 원본 시험은 미수행.

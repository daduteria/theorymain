# M04-09 — Sequencing: 염기 판독, 계수 및 발현 정보 v0.1

- ID: AT-M04-SEQ / 2026-12-19 KST
- Sequencing 일반에서 bulk RNA-seq count 분석을 대표 사례로 분리한다. DNA 변이, single-cell/UMI, long-read, spatial 등은 다른 data generating model을 요구. 실제 sequence·특정 생물 대상·조작 조건은 미제공.
- [23 공통](23_M04_ASSAY_KNOWLEDGE_MAP.md), [21 통계](21_PROBABILITY_STATISTICAL_INFERENCE_AND_TRUST.md), [22 DOE](22_MODERN_EXPERIMENTAL_DESIGN_AND_IDENTIFICATION.md).

## 1. 물리적/정보적 연쇄
시료 핵산·전사체 상태 → 추출·library preparation·변환 및 선택/증폭 → sequencing platform의 물리적 판독(예: 광학적 신호 또는 이온전류 등) → base calls 및 품질 → 정렬 또는 transcript quantification → feature counts/추정량 → normalization·비교 → 발현/변이/기능 후보.
각 platform별 error 및 chemistry가 다르다. raw instrument signal과 base-called reads를 구별한다. Sequencing의 count는 표본의 일부로 관측된 read/fragment/UMI 수이지 해당 cell의 절대 분자 수와 자동 등치되지 않는다. bulk mixture는 cell composition과 cell-state 변화를 혼합할 수 있다.

## 2. 자료 구조
| 층 | 자료 | 필요 정보 |
|---|---|---|
| instrument/raw | 기기별 원신호 | acquisition, chemistry, run, raw provenance |
| read | FASTQ sequence·base quality 등 | library/sample IDs, platform, QC, filtering |
| mapping/quantification | alignment BAM/CRAM 또는 transcript mapping/quant results | reference genome/transcriptome version, aligner, annot |
| count matrix | gene/feature × sample, 정수 counts(일부 다른 방법은 추정 counts) | feature definition, mapping ambiguity, library depth, sample design |
| derived | normalized abundance, logFC/CI, p/FDR | model·offset·dispersion·test family·selection |
| biological interpretation | gene/pathway/condition association | independent sample, covariates, validation·claim bound |

Phred Q의 관례는 Q=−10 log10 p_error. Q30은 정의된 오류 확률 0.001에 대응하나 실제 base calling의 calibration을 별도 확인. read 품질을 생물학적 가설 진실 확률로 바꾸지 않는다.

## 3. 확률적 생성 모델의 대표 예
고정된 library size n에서 단순 독립 feature sampling이면 vector count~Multinomial(n,p); 특정 feature marginal Binomial, 희귀 feature/limit에서 Poisson 근사. 실제 생물학적 차이·library variation·selection 때문에 overdispersion 발생 가능. bulk RNA-seq 분석에서 Negative Binomial (NB, gamma–Poisson 혼합 표현 가능)을 자주 사용한다.
DESeq2의 대표 모델:
K_gi ~ NB(μ_gi, α_g), μ_gi=s_i q_gi, Var(K_gi)=μ_gi+α_g μ_gi²; log q_gi = x_i^T β_g (log base convention을 명시).
s_i: sample size factor, α_g: gene-specific dispersion, x_i: experiment design. 이는 관측 count의 조건부 모형이지 모든 발현의 자연 분포. gene 간 compositional constraints와 normalized scale, batch 및 estimation, reference/offsets 가정. 작은 표본에서 dispersion shrinkage 등 방법의 조건과 진단 별도.
scRNA-seq UMI count/zero·donor/cell 계층, 조성/mixture, dropout 기작은 bulk의 모델을 기계적으로 복제할 수 없다. UMI가 곧 절대적 분자 수 또는 independent biological samples라는 의미는 아니다.

## 4. 분포·추론 구분
| 층 | 후보 | 제한 |
|---|---|---|
| base-call 오류 | categorical, context-dependent error | 품질 calibration·platform·alignment |
| read count | multinomial/binomial/Poisson idealized | library composition, dependence, sampling |
| biological count | NB GLM 등, variance mean relation | size factor·dispersion·design 및 model fit |
| normalized/log-transformed | QC/시각화용 transformed continuous | 원 counts 기반 검정의 likelihood와 혼용 금지 |
| gene-wise test / pathway | effect/CI, multiple-testing FDR | family, correlation, data reuse, enrichment assumption |

실제 count 자료의 mean–variance, size factors/normalization, PCA 등의 탐색, dispersion fit 및 residual/outliers, sample batch, mapping/multi-mapping, compositional/global shift, independent replicates. p값은 transcript association을 제시; gene expression의 기능적 영향 및 인과 조절 직접 측정 아님. transcript count/TPM과 raw counts, normalized counts의 차이를 저장한다.

## 5. DOE 및 판별
독립 sample/donor, library batch, extraction/run, reference annotation, sequencing depth와 생물학적 반복의 trade-off, 표집·처치·pairing·다중성의 등록, reference/technical quality 및 원자료. batch와 condition 완전 혼입이면 사후 regression만으로 두 효과 식별 불가. read를 더 얻으면 sampling noise를 줄일 수 있지만 sample 간 variation을 대체하지 못한다. gene test 및 pathway hypothesis의 exploratory/confirmatory status를 분리. 선택적 검증에서 same material/same bias의 중복을 기록.
여러 cell type을 섞은 bulk RNA-seq에서 상대 transcript 비중이 커진 이유가 cell fraction 변화인지 각 cell 내 발현 변화인지 모호할 수 있음. 별도의 공간·개별 세포·단백질 및 기능 관측/조작으로 판단.

## 6. 산술 예시 및 M05
가상 count mean μ=100, NB dispersion α=.1이면 variance=100+.1×100²=1100. Poisson은 같은 평균에서 variance 100. SD≈33.17 vs 10. 이 가상의 overdispersion에서 단순 Poisson 비교가 분산을 과소 추정할 수 있다는 설명이다. 실제 gene-specific α는 미확보.
M05: transcript abundance/mixture, library size·composition, mapping/feature-specific bias/error, count model dispersion, batch 및 donor hierarchy, multi-testing/selection. Known truth simulations에서 size effects·FDR/power/coverage, real data의 독립 확인 및 외부 조건 성능 평가. differential expression만으로 protein-level의 차이를 증명하지 않음.

## 7. 근거 및 자료 후보
- Love MI, Huber W, Anders S (2014), [DESeq2](https://doi.org/10.1186/s13059-014-0550-8), [DESeq2 vignette — model](https://github.com/thelovelab/DESeq2/blob/devel/vignettes/DESeq2.Rmd): 검색 결과의 GLM/NB/size factor 관련 부분 확인; 버전별 실제 실행은 없음.
- [Anders & Huber (2010)](https://link.springer.com/article/10.1186/gb-2010-11-10-r106): count differential expression의 NB variance 모델 설명.
- [NCBI GEO GSE52778](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE52778): human airway smooth muscle transcriptome의 RNA-seq 연구 accession 공개 메타데이터 확인. sample map/paired structure/counts/처치/파일 version은 다운로드 후 검증할 항목으로 기록. 임상 치료 효과 판단·실제 분포 fitting·재분석 없음.

**주장 상한:** 정의된 sequencing/quantification/normalization의 상대적 분자·read/feature 정보 및 통계적 비교. 절대 발현량·단백질 기능·기전은 추가 근거 필요.

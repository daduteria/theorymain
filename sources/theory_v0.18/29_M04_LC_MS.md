# M04-06 — LC-MS(/MS): 분리·이온화·질량대전하비 및 파편 정보 v0.1

- ID: AT-M04-LCMS / 2026-12-19 KST
- LC-MS의 공통 원리와 bottom-up proteomics 중심의 연구 카드. 대사체, intact protein, 표적 정량, DDA/DIA 등 분석 목적·모델 구별. 실험 레시피 아님.
- [23 공통](23_M04_ASSAY_KNOWLEDGE_MAP.md), [20 계측](20_MEASUREMENT_CALIBRATION_AND_METROLOGICAL_TRUST.md), [21 통계](21_PROBABILITY_STATISTICAL_INFERENCE_AND_TRUST.md).

## 1. 전방 연산
LC에서 분자별 유지·분리, MS에서 이온화와 m/z 분리/검출을 수행한다. MS/MS는 선택 또는 구간별 이온의 파편 패턴을 이용한 분자/peptide 동정 정보를 제공한다. bottom-up에서 단백질을 peptide 정보로 간접 추론하므로 공유 peptide, protein grouping, PTM, isoform 구별의 식별성을 따로 평가. 질량 분석이 전체 원래 분자량/분자 수를 곧바로 준다고 가정하지 않는다.
시료 분자 상태 → 추출/분리·(해당 시 peptide 생성) → retention time → 이온화(효율/전하·동위원소) → m/z·intensity(±fragment) → feature/동정 → 정량/단백질 그룹 → 비교.

## 2. 실제 관측 기록
| 자료 층 | 변수 | 계보 및 기준 |
|---|---|---|
| raw scan | time, m/z, signal, charge/scan metadata | vendor raw 혹은 변환 전·후 provenance |
| MS/MS | precursor, fragment m/z/intensity | acquisition strategy, collision/selection metadata |
| chromatographic feature | RT, peak width/area, isotope envelope | alignment·integration 및 detection rule |
| PSM/peptide/protein ID | 후보, score, q/FDR, mapping | search space, database version, filtering |
| quantitative matrix | peak area/intensity/ratio, missing status | injection/run, sample, internal reference, batch |
| 주장 | abundance comparison, ID confidence | distinct ID/quant FDR, independent measurement |

## 3. 모델의 의미
국소 단일 feature에서 Y_i≈a_i c_i + b_i + ε_i, a_i는 separation/recovery/ionization/transmission/detection의 합성 감응. matrix에서 ion suppression 등으로 a_i 변동 가능; peak intensity 변화=농도 변화 아님. 넓은 범위에서는 비선형·포화·다른 물질 중첩.
전하 z의 이상화된 단순 protonated ion에서 m/z=(M+z m_H)/z (M은 중성 질량, m_H 질량 규약 명시). 다른 adduct/isotope/전하 상태 고려. 동등한 m/z만으로 구조·서열 동정 불가. 표적 분자의 확인 및 정량은 별개.
PSM FDR와 biological differential abundance FDR를 서로 바꾸지 않는다. target-decoy 등 방법의 가정과 PSM/peptide/protein 수준 및 평가군을 기록.

## 4. 분포 및 통계
- detector count/신호: 이상화 shot Poisson/continuous detector noise, preprocessing 등; 실제 intensity가 integer count라고 가정 금지.
- chromatographic peak·residual: Gaussian형 등 경험적 peak 모델 후보, tailing/coelution·상관 residual·baseline. peak 형태의 Gaussian과 sample 농도 정규분포는 다르다.
- peptide/protein 양수 intensity: log scale 근사/로그정규 후보, mean–variance 구조·배치 및 drift. detectability 의존 missing, 구조적 부재·stochastic acquisition·처리 누락 등 구별. 모든 누락을 0 또는 낮은 임의 값으로 채우지 않는다.
- feature/PSM selection 및 ID score 분포는 검색 도구에 조건부. multiple detection/ID 및 differential tests의 family 구분.
- 실제 independent sample 단위의 paired/linear/계층 방법, 피처 간 의존·normalization 및 다중성·protein inference uncertainty. 전역 intensity normalization이 모든 생물학적 전역 변화에 적합하지 않음.

## 5. 설계와 실패
독립 sample과 preparation/injection/run, 동시 batch·run order, internal/reference standard(해당되는 경우), blanks/carryover, instrument QC, matrix·recovery, peak integration·정확 질량/동정 검증 및 quantitative range. 분석 조건과 batch 완전 혼입 검토. ID만 있거나 검출이 안 되었다고 절대량 결정을 하지 않는다.
공유 peptide로 protein A/B의 양을 구분할 수 없다면 새로운 unique feature 혹은 다른 검증이 필요. MS/MS 측정·orthogonal data라도 동일 전처리의 bias 공유 가능.

## 6. 산술 예시 및 M05 입력
가상 Y=a c. sample1 a=2,c=5→10; sample2 a=1,c=10→10. 신호 같아도 농도 다름. 역문제를 풀려면 적합한 참조/분리 및 응답 모델 필요. 동일 m/z의 isomer도 가능한 경쟁 설명.
M05: 후보 chromatographic signals, mass measurement/resolution 및 charge/isotope, fragmentation/ID scoring, ionization efficiency/matrix, drift/carryover·missing and selection, feature alignment and batch, reference uncertainty. 검증: known mixture/spike-in에서 정량 및 detection, FDR calibration 및 독립 표본의 효과/예측. 실제 물성·parameter 또는 장비 세팅 미확보.

## 7. 근거·자료
- [Comprehensive Overview of Bottom-Up Proteomics Using Mass Spectrometry](https://pmc.ncbi.nlm.nih.gov/articles/PMC11348894/): 정량 intensity의 log transformation, normalization 관련 부분. 로그 변환이 정상성/결측 해결을 보장하지 않음.
- [Diagnostics and correction of batch effects in large-scale proteomic studies](https://link.springer.com/article/10.15252/msb.202110240): drift 및 missing 포함 batch 문제의 공개 설명.
- [PRIDE repository](https://www.ebi.ac.uk/training/online/courses/pride-quick-tour/what-is-pride/): 식별·정량·실험 기술/생물 메타데이터 및 spectra 관련 저장 구조.
- [PRIDE PXD001819 — yeast-UPS1 standard LC-MS/MS dataset](https://www.ebi.ac.uk/pride/archive/projects/PXD001819): 표준 혼합물을 이용한 label-free LC-MS/MS 연구의 공개 accession/설명 확인. 정량 모델·missing·회수의 자료 후보. 원 spectra 및 metadata 파일은 아직 받지 않음. 실제 모델 검증·추정 결과 없음.

**주장 상한:** 지정된 분리·이온 검출·동정 및 정량 모델의 분자/peptide feature와 조건부 상대/절대량. 단일 신호/ID로 생물학적 기전 확정 금지.

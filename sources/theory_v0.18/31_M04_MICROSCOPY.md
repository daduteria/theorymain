# M04-08 — Microscopy: 공간 구조의 투영과 이미지에서의 정보 추출 v0.1

- ID: AT-M04-IMAGE / 2026-12-19 KST
- 광학 및 형광 현미경의 이미지 분석 중심. 전자현미경·AFM·특수 super-resolution 등은 서로 다른 관측 계약 필요.
- [23 공통](23_M04_ASSAY_KNOWLEDGE_MAP.md), [20 계측](20_MEASUREMENT_CALIBRATION_AND_METROLOGICAL_TRUST.md), [22 DOE](22_MODERN_EXPERIMENTAL_DESIGN_AND_IDENTIFICATION.md).

## 1. 물리적 연쇄
분자의 광학적 특성/표지·위치·시료 내부 환경 → 조명/여기 및 산란·흡광·형광 → 광학 전달(Point Spread Function, PSF) → detector sampling/pixel → 보정·projection/deconvolution → segmentation·tracking·feature → 공간/형태/시간 가설.
이미지는 관측하는 파장·PSF 및 sampling으로 제한된 공간적 투영이다. 픽셀 크기와 실제 광학 분해능을 구별한다. 평면 영상과 3D/시간 관측은 다른 정보. 서로 다른 실제 구조가 같은 projection을 만들 수 있다. label/separation 특이성, photo-bleaching, optical artifacts, 시야 선택에 따라 관측 상태가 변한다.

## 2. 자료와 계보
- raw or calibrated pixel/voxel arrays, image channels,z,t coordinates; pixel spacing·axes·bit depth 및 detector settings.
- sample/plate/well/field/cell/pixel 계층, focus·illumination/reference metadata, acquisition/sampling 계획·selection log.
- segmentation masks/object labels, tracking IDs, ROI/algorithm/human annotation version, preprocessing parameters, uncertainty.
- feature table(cell count·size·shape·intensity·spatial distance etc.), 집단 요약·paired/independent comparison. Mask가 원영상 대신 전체 근거를 대체하지 않음.

## 3. 모델
예시 선형 shift-invariant imaging approximation: E[Y(x)]=g[(h * X)(x)+b(x)] (h는 PSF, X는 형광 방출 강도 분포 등, g는 detector 변환), sampling·noise 추가. photon counting에서 conditional Poisson 이상화, 전자 read noise 연속 근사, detector clipping·offset·gain 등을 분리. 공간 PSF coupling, optical aberration/illumination 및 temporal drift 모델은 실제 장비에 따라 바뀐다. blind deconvolution은 X와 h 모두 unknown이면 추가 자료/규제가 필요한 역문제. 후처리가 실제 소실 주파수 대역·3D 구조를 보편적으로 복원하지 않는다.

## 4. 분포 계층
| 층 | 후보 분포/모형 | 주의 |
|---|---|---|
| photon count | Poisson 이상화 | intensity dependence, electronic noise 및 saturation |
| pixel intensity | Poisson-Gaussian/연속 residual/공간상관 | 픽셀 독립 및 정규성 자동 가정 금지 |
| count/object | Poisson/negative binomial/binomial | detection/merge/split 및 field area exposure |
| object feature | skew/log-normal/mixture·spatial/hierarchical | segmentation error, heterogeneous population |
| tracking/time | state-space/temporal correlation | censoring/dropout, frame rate 및 perturbation |
| sample-level effect | mixed model, permutation at assigned unit | field/cell/pixel pseudo-replication |

세포 안 특정 marker의 공간 공위치(co-localization)는 해상도 내 overlap에 관한 관측이지 직접 물리적 결합의 증명이 아니다. threshold 및 projection이 바뀌면 measure 및 인과 해석도 바뀐다. 이미지 증강/학습데이터의 누수와 test split을 donor/plate 등 독립 단위에서 점검.

## 5. DOE와 실패
생물 시료·well·field의 배정 구조, sampling 시야 및 blind measurement, intensity/PSF·illumination QC, 적절한 spectral/control/marker, focus, gain, saturation, segmentation/annotation uncertainty와 inter-rater 검토. 표준 object 및 independent image 검증의 목적을 보존. 실제 장비 조건/수치 승인 없음.
이미지 분석의 정답 주석은 작업 정의에 조건부이며 biologically exact ground truth로 자동 승격 금지.

## 6. 가상 산술 예시와 M05
5 independent wells, each 6 fields, 100 cells/field로 3,000 cells 관측 가정. 독립 처치 배정 unit이 well이면 max 5 wells의 배정 기반 비교이지 3,000 independent treatment replicates가 아님. 추가 field는 spatial variability 및 within-well 추정 개선 가능. 샘플 및 donor 관계 따라 독립성이 더 제한될 수 있다.
M05: ground-truth candidate object/trajectory, PSF·sampling・photon/read noise, illumination/bleaching/saturation, segmentation/classification and sampling hierarchy, out-of-focus and overlap. 합성 truth는 segmentation/error/coverage 및 조건별 회복 평가, 실제 independent annotated images 및 물리적 calibration으로 외부 검증. 실제 PSF/모수/원영상 적합 미수행.

## 7. 근거 및 실자료 후보
- [QUAREP-LiMi (2021)](https://www.nature.com/articles/s41592-021-01162-y): light microscopy 품질 평가 및 재현성 연구 소개.
- [Broad Bioimage Benchmark Collection](https://bbbc.broadinstitute.org/): 공개 이미지/annotation 및 benchmark.
- [BBBC006](https://bbbc.broadinstitute.org/BBBC006): focus 변화의 U2OS cell imaging 및 field/핵 계수 자료 후보; 저장소 설명에서는 768 fields of view 및 optimal focus 이미지에서 자동 핵 검출/계수로 명시. 자동 주석이 완전한 독립 truth인 것은 아님. 이미지·counts 파일 및 metadata를 다운로드/재분석하지 않음.
- [BBBC022](https://bbbc.broadinstitute.org/BBBC022): Cell Painting, field/plate/channel·metadata 구조의 사례 후보. 16-bit TIFF 및 well/field 계층 공개 설명 확인. raw 미확보.

**주장 상한:** 지정된 해상도·표지·영상처리·샘플 범위에서의 공간 정보/표현형·동역학. 직접 결합·기전·모든 3D 구조의 단독 입증 아님.

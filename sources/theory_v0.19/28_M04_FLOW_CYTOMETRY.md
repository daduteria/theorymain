# M04-05 — Flow cytometry: 개별 사건의 다변량 광학 정보 v0.1

- ID: AT-M04-FLOW / 2026-12-19 KST
- 광학 유세포분석 중심. Mass cytometry, sorting, imaging cytometry, spectral cytometry는 다른 관측 연산을 추가하는 별도 변형. 실행 레시피 아님.
- [23 공통](23_M04_ASSAY_KNOWLEDGE_MAP.md), [22 DOE](22_MODERN_EXPERIMENTAL_DESIGN_AND_IDENTIFICATION.md).

## 1. 물리적 원리 및 대상
개별 세포/입자가 관측 영역을 통과하며 산란과 형광의 다채널 신호를 생성한다. scatter는 크기·굴절률·내부구조 등 여러 특성에 의존하고 FSC/SSC를 크기/과립성의 절대값으로 바로 치환하지 않는다. 형광 표지의 대상 특이성 및 채널 overlap, autofluorescence, detector gain, saturation, pulse properties가 관측에 영향을 준다.
원상태(세포군·세포별 표지·표현형) → 시료에 포함·통과한 사건 → 광학 신호 → electronic pulse feature → 보정/변환 → gate/clustering → 빈도·intensity·상태 후보.

## 2. 원자료 및 계층
| 데이터 | 의미 | 필수 맥락 |
|---|---|---|
| FCS/list-mode matrix | event×channel; pulse area/height/width, time 등 장비별 | instrument 설정, fluorophore/target, raw file 및 채널 mapping |
| 보정 데이터 | 채널 중첩 compensation 또는 unmixing 후 수치 | controls, spillover/mixing matrix, 처리 순서·버전 |
| 변환·gate | logicle 등 scale, gate membership/좌표·계층 | negative value 처리, gate 기준·부모 집단·operator/model |
| 표본 요약 | 비율, count, 중앙값 형광, multidimensional distribution | denominator, event loss, biological sample·run |
| 결과 | 조건별 effect·CI·다중성 | 분석 단위·관측 정의·독립 확인 |

## 3. 관측 모델 및 정보 손실
국소 선형 관측 Y_i = M F_i + b_i + ε_i(컬러 혼입 행렬 M, 분자 신호 F, 배경 b). 적절한 보정에서 M의 근거·rank/조건수·오차 공분산이 필요. 보정 과정은 noise를 증폭하고 negative 수치를 생성할 수 있다; 음수=음의 분자 수 아님. Spectral unmixing의 실제 모델은 별도. gate로 event를 분류하면 다변량·연속 상태 정보가 선택/축약될 수 있다.
예: 표지 A와 B의 상관 및 집단의 다봉성은 개별 채널 평균만으로 재구성 불가.

## 4. 분포와 추론
| 층 | 후보 | 조건 |
|---|---|---|
| 광자/전자 검출 | shot noise의 Poisson 이상화 + 전자·배경 noise | signal level 및 장비 변환·saturation |
| cell event intensity | skew/heavy tail/multimodal·mixture, 다변량 correlation | 집단 혼합/보정 후 음수·scale; 정규성 강제 금지 |
| 명확한 gate의 event 분류 | Bernoulli/binomial, 범주 joint multinomial | 독립 event 및 공통 확률의 특수 가정, gate error·sampling bias |
| sample별 비율 | 계층 binomial/beta-binomial 등 | donor 간 변동·0/1·composition, 과산포 |
| sample별 intensity/contrast | 로그척도·robust/계층 후보 | 양수 여부, normalization/배치/게이트 선택 |

진단: raw time/채널의 QC 및 이상 사건, 분포/혼합·gate 민감도, sample 수준 모델 잔차, batch, independent replication. 수만 events라도 그 세포가 동일 donor에서 추출된 경우 수만 독립 donor를 의미하지 않는다. 고차원 marker/gate 탐색에는 선택 및 multiplicity 관리 필요.

## 5. 설계와 주장 상한
- 독립 실험 단위와 처치 배정·sample/run/batch, 이벤트 선택·손실을 기록.
- 단일 표지/reference 및 background/negative, 경계 판정 보조 대조(FMO가 해당되는 경우 등) 목적, compensation/unmixing 및 gating version. 구체적 실험 조건/허용 수치 미확보.
- 표지가 변화해도 실제 세포 분화/활성 등의 기전 또는 세포 절대 수가 변한 것인지 구별. 비율은 denominator 변화의 영향을 받음.
- gate boundary 변화, debris/doublet·선택된 사건, autofluorescence/검출 효율 차이 및 batch drift; 동일 marker 판정이 독립된 검증 근거는 아니다.

## 6. 산술·M05
가상 한 sample에서 1,000 accepted independent events 중 100 positives, p_hat=.10, 이항 SE≈sqrt(.1·.9/1000)=.00949. 이는 정해진 gate/error-free 분류 및 event sampling에 대한 기술적 불확실성일 뿐 독립 생물 시료 간 variation의 SE가 아니다. 비율 .1→.2가 양성 절대 수 100→200인지, 전체 수 감소로 100/500이 된 것인지는 구별 불가.
M05: cell population/multivariate latent mixture, optical mixing·noise, out-of-range/saturation, event loss and classifier/gating, count·composition, sample hierarchy. 알려진 혼합의 판별 및 gate sensitivity, 실제 독립 참조·형광 표지/기능 관측과 비교.

## 7. 근거 및 실제 데이터 후보
- [MIFlowCyt (2008)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2773297/): 실험 및 장비·광학/전자·자료의 보고 구조.
- [MIFlowCyt checklist](https://doi.org/10.1002/cyto.a.20941): list-mode 원파일·보정·변환·gate 및 대조 관련 발췌 확인.
- [FlowRepository FR-FCM-Z8P9](https://flowrepository.org/id/FR-FCM-Z8P9): 네 독립 판단자가 주석한 flow cytometry 데이터라고 저장소 메타데이터에 기재. gate 재현성/분류 변동 연구 후보. 주석이 ground truth라는 보장은 없고 저장소 보고 점수 자체는 품질 보증이 아니다. FCS 파일 및 주석 미다운로드·sample map 미검토.

**주장 상한:** 지정된 표지·관측·gate 및 sample 범위에서의 이벤트 특성/구성. 분자량·세포 기능·기전의 직접 증명 아님.

# M04-02 — Western blot: 분리 위치와 분자 인식의 결합 v0.1

- ID: AT-M04-WB / 2026-12-19 KST
- 방법론 카드. 실행 절차, 특정 항체·대상 또는 로딩 조건 확정 아님.
- [23 공통](23_M04_ASSAY_KNOWLEDGE_MAP.md), [20 계측](20_MEASUREMENT_CALIBRATION_AND_METROLOGICAL_TRUST.md), [24 ELISA](24_M04_ELISA.md).

## 1. 원리 및 관측 구조
대표적인 변성 SDS-PAGE 기반 Western blot에서는 단백질이 전기영동에서 대체로 크기에 따라 분리되고 막으로 이동한 후 항체 인식과 광학적 검출을 거쳐 band 신호로 기록된다. 전기영동의 분리, transfer, recognition, reporter detection은 별개의 변환이다. 비변성/특수 변형은 별도 카드 필요. band 위치는 겉보기 분자량과 관련되지만 이동 특성이 항상 실제 질량과 일대일 대응하지 않는다. 항체 결합 여부와 겉보기 크기의 결합 증거; 서열·PTM·기전 자체의 확정은 아니다.

원 단백질 상태 → 추출된 양 및 형태 → 크기별 분리 → 막에 전달된 양 → 인식 가능량 → detector 신호 → band 영역/배경 추정 → 정규화·비교.

## 2. 실제 자료의 층
| 관측/파생 | 정보 | 메타데이터 |
|---|---|---|
| raw/uncropped image | 2D pixel intensity, exposure 별 기록 | 검출기, 원이미지 보존, saturation |
| marker/ladder 위치 | apparent size reference | marker와 gel·조건 |
| band ROI | 위치, 폭, 적분 신호, local background | ROI rule, 처리 버전 및 선택 |
| target/normalizer | 양수 상대 signal 또는 비율, 무차원 fold | 로딩량/total protein·reference, 공유 보정 |
| 시료/gel/막/batch | 독립 시료와 반복 구조 | 배정·반복·lot·run |

## 3. 모델
유효 선형 범위의 단순 모델 Y_i=b_i + g_i·T_i·E_i + ε_i. T_i: 실제 대상량; E_i: transfer 및 인식 등 종합 효율; g_i: detector gain. ROI 주변을 이용한 배경 제거는 실제 신호·noise를 함께 변화시킨다. detector clipping과 항체/기질 단계에서의 비선형성은 다른 실패.
R=Y_target,corrected/Y_ref,corrected. R의 상대적 비교가 의미 있으려면 두 채널 유효 범위, reference의 안정성 및 공통 요인 상쇄가 검증되어야 한다. denominator의 측정 오차와 공분산, ratio의 편향을 고려. housekeeping protein은 모든 조건에서 불변이라고 가정할 수 없으며 total protein normalization도 실제 로딩·반응 조건을 검토한다.

## 4. 데이터 분포와 통계
- pixel/광자 수준: photon-count Poisson 이상화 + detector read noise/비선형 처리. 개별 pixel 독립 가정 금지; PSF/배경/ROI 상관.
- band 적분값: 선형 범위와 충분한 신호에서 국소 연속오차 근사 가능. exposure 및 background 영향, 검출한계 미만 및 clipping은 별도.
- 생물 반복의 양수 relative abundance/log ratio: 로그척도 모델 후보; 정상 reference·양수·잔차/분산 점검. denominator≈0, 미검출에 로그 자동 적용 금지.
- gel/run/donor 의존을 모델로 보존; 기술 재노출/동일 막의 두 이미지는 독립 생물 시료 아님. 사전 band 선택·ROI 및 다중 표적 비교의 영향 관리. 결과는 effect+CI/bounds, 적절한 독립 반복.

## 5. 설계와 실패
독립 추출 시료/실험 배정, gel 혹은 membrane 차단·공유 참조, marker·대상 특이성 대조, 동적 범위 및 신호 saturation, normalizer 안정성, full-image provenance. 처치와 gel/batch가 완전 혼입되면 통계 보정만으로 효과 분리 불가.
- 동일 band 이동 위치의 다른 단백질이나 분해/수식/동형체, 교차 인식.
- transfer 차이 또는 일부 형태 인식 실패; 감소값=단백질량 감소 아님.
- 원이미지의 일부 잘라낸 band만 유지하면 새 목적의 대조, 포화·배경을 평가하기 어려움.
- 정규화 기준이 처치에 반응하면 목표 해석이 변경됨.

## 6. 설명용 산술·시뮬레이션
가상 baseline (target,ref)=(100,100), 조건 B=(100,50): ratio가 1→2이지만 target 신호는 동일하다. 기준 변화가 만든 겉보기 fold 변화. 따라서 원신호와 정규화 규칙을 함께 저장.
M05 후보: 단백질 분리/위치 모델, transfer·binding 효율, optical image formation·background·saturation, ROI/normalizer error and covariance, 계층 반복. 분포 모수 실제 데이터에서 근거화. 모의 이미지/known abundance로 추정 오차와 ROI 선택 편향, 독립 시료 및 별도 분석 원리로 판별력을 확인.

## 7. 출처 및 자료 후보
- Taylor et al. (2013), [A Defined Methodology for Reliable Quantification of Western Blot Data](https://link.springer.com/article/10.1007/s12033-013-9672-6): 정량 Western blot의 신뢰와 선형성 문제에 대한 연구 논문 정보/발췌 확인. 문헌 그림과 원시량 자료의 재분석 가능 여부 별도, actual raw image 미확보.
- [LI-COR normalization handbook](https://www.licorbio.com/support/contents/applications/western-blots/normalization-handbook.html): 관련 기술 공급자의 선형 영역/정규화 설명. 독립 학술 근거와 구별; 특정 제품 권장 아님.
- 요구 자료: 비크롭 원영상, exposure/채널, ladder 위치, ROI 및 background, 표준/참조, 독립 sample map 및 실제 protocol. 특정 공개 이미지셋 식별·검증 미완료.

**주장 상한:** 정의된 항체와 분리·검출 조건에서의 band 신호 및 검증된 상대량. 정확한 질량·서열·형태·활성, 독립 기전의 직접 증명 아님.

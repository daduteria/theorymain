# 보고서 모음

- 갱신: 2026-12-20
- 지금까지 만든 보고서를 한곳에서 찾도록 정리한 목록이다. 파일은 원래 자리에 둔다. 문서끼리의 링크와 코드가 쓰는 경로가 깨지지 않게 하기 위해서다.
- 공개 사본: GitHub `daduteria/Aitia_first`(공개 저장소). 이 브랜치 커밋 `ed51b66` 시점의 파일 전체(원자료, 코드, 결과 포함, 커밋 기록은 없음). 이후 변경은 자동으로 반영되지 않는다.
- 처음 읽는다면 **"빠르게 읽기"** 순서를 따른다.

## 빠르게 읽기 (6개)
1. [ROADMAP](ROADMAP.md): 지금 어느 단계인지, 다음 할 일
2. [R1–R9 반영 보고서](reviews/R1-R9_APPLIED_REPORT.md): 원문 사업계획서와 맞추고, 핵심 제품을 정한 결정(D8)
3. [NMR 1–4차 전 과정 보고서](../experiments/NMR_PILOTS_REPORT.md): 검증 실험 전체 흐름과 결과
4. [NMR 4차 재현 감사](../experiments/nmr_pilot4/AUDIT.md): 결과를 다시 만들 수 있는지
5. [검토 04 대조, 결정론·씨앗 보고서](../experiments/NMR_REVIEW04_SEED_REPORT.md): 씨앗을 바꾸면 무엇이 바뀌는지, 5차 설계 검토
6. [검증 실험 가이드북](VALIDATION_GUIDEBOOK.md): 다음 실험에 그대로 쓰는 절차

---

## 1. 사업·계획
| 일자 | 보고서 | 내용 |
|---|---|---|
| 12-19 | [ROADMAP](ROADMAP.md) | 단계 P0–P4, 관문, 확장 X01–X12, 진행 기록 |
| 12-19 | [작업 파트 개요](plan/00_OVERVIEW.md), [WP1–WP9](plan/) | 파트별 범위와 완료 조건 |
| 12-19 | [비즈니스 모델](BUSINESS_MODEL.md) | 진입 시장, 캔버스, 수요 검증 계획 D0–D5 |
| 12-19 | [핵심 엔진 K0](CORE_ENGINE.md) | 근거 커널 설계, 불변식 I01–I20 |
| 12-19 | [결정 기록](DECISIONS.md) | 열린 결정과 내린 결정 D1–D8 |
| 12-19 | [원자료 지도](SOURCE_MAP.md) | 받은 원자료 80개 색인 |

## 2. 원문 대조·결정
| 일자 | 보고서 | 내용 | 결론 |
|---|---|---|---|
| 12-19 | [원문 사업계획서 부합도](reviews/ORIGINAL_PLAN_ALIGNMENT.md) | 원문 명제 A–L 대비 나아진 점·퇴보한 점. 부록 1 에피네프린 재현 포함 | 정정안 R1–R9. 에피네프린 4개 시나리오 수치 일치(R) |
| 12-19 | [R1–R9 반영 보고서](reviews/R1-R9_APPLIED_REPORT.md) | 정정안 적용과 D8 결정 | 핵심 제품 = 대안 × 대조군 판별 → 층별 주장 상한 |
| 12-20 | [MVP 계획서 05 확인·단계 A 감사](reviews/MVP05_STAGE_A_AUDIT.md) | M0·make-bio-database·NMR 실행 감사, 재사용 분류, NMR 규칙 구멍 5개 확인 | D3 ④안 권장(확정은 사용자). 라이선스 확인 필요 |
| 12-20 | [단계 B 보고서 — K0 커널과 참조 어댑터](reviews/STAGE_B_REPORT.md) | D3 ④ 실행: M0 포크 원장 `engine/`, 근거 지위 네 갈래, make-bio-database 참조 어댑터(복사 없음), NMR 계약 R-A..R-J. 로그 `reviews/stage_b_logs/` | 시험 134/134, 규칙 23/23·검사 자리 113/116 지켜짐, NMR 결함 5개 해결(실제 기록 53,200건 거부 0, Python 대조 불일치 0). 사용 권한은 U |
| 12-20 | [WP3 보고서 — 정당화·대안 판별·층별 상한](reviews/WP3_REPORT.md) | K0 본체: 사건 7종, 규칙 50–57, `support`·`ceiling`·`review_queue`·`independent`. 로그 `reviews/wp3_logs/` | 시험 210/210, 규칙 31/31·계산 규칙 23/23 지켜짐, I01–I12·I14·I15·I17–I20·원문 사례 3개 통과(고정물). 실제 사례 판정 0건 |
| 12-20 | [WP4 보고서 — 판정 보고서·변경 영향·과거 시점](reviews/WP4_REPORT.md) | `report`·`impact`(미리보기)·`asof`, 샘플 보고서 3장(합성) `generated/samples/`. 로그 `reviews/wp4_logs/` | 시험 239/239, 규칙 31/31·계산 규칙 33/33·검사 자리 156/159 지켜짐. 검사기 오류 1건 정정. 실제 사례 보고서 0건 |

## 3. NMR 검증 실험
### 3.1 종합
| 일자 | 보고서 | 내용 |
|---|---|---|
| 12-20 | [1–4차 전 과정 보고서](../experiments/NMR_PILOTS_REPORT.md) | 왜, 어떻게, 차수별 경과, 누적 표, 정정, 외부 검토 03·04 대조, 재현 감사 요약 |
| 12-20 | [분류 원리](../experiments/NMR_PRINCIPLES.md) | 이성질체, 위상 관계, 확률, 동위원소 표지 시험 |
| 12-20 | [검토 04 대조, 결정론·씨앗](../experiments/NMR_REVIEW04_SEED_REPORT.md) | 무작위 위치 전수, 스레드 불변, 씨앗 민감도, 5차 설계 검토 |
| 12-21 | [5차 단계 B 탐색 프로필](../experiments/nmr_pilot5/RESULTS_B.md) | 4차 시험 묶음 2,000개 층별 일치·위험·수행률, 시드 3개 안정성, 군집 재표집, 대표성 공백. 계획 [PLAN](../experiments/nmr_pilot5/PLAN.md), [층별 표](../experiments/nmr_pilot5/results/PROFILE_TABLES.md) |
| 12-21 | [5차 후속 연구 계획 (Track A·B)](../experiments/nmr_pilot5/RESEARCH_PLAN.md) | 감사, 판별 개선·한계 원인 경쟁 가설 H1–H8, 통계 설계(표본 수·군집·다중 비교), 시드·조기 종료 분리, 확증 예약, LIM 연계. 사전등록 [PREREG_X](../experiments/nmr_pilot5/PREREG_X.md), 한계 목록 [limits.jsonl](../experiments/nmr_pilot5/limits.jsonl) |
| 12-21 | [5차 탐색 실험 X0–X2 결과](../experiments/nmr_pilot5/RESULTS_X.md) | 확증 예약, 시드·조기 종료 분리(5시드×3군), 배정 기반 원인 진단 | 시드 민감도 = 조기 종료 검증 표본(끄면 결정적). 겹침 불일치 63–67%는 판정 쌍 오지정(LIM-07), 피크 초과는 갈림 부족(LIM-08), H3 비지지 |
| 12-21 | [5차 Track E 외부 자료 확보·검증 체계](../experiments/nmr_pilot5/external/EXTERNAL_RESEARCH_REPORT.md) | 권리 감사(AITIA 7개 부분), NMRexp·BMRB 수량·호환성, 해상도 전환 계약(RTC)·LIM 대응, BMRB→ChEBI→Rhea 연결 | 4차 조건 외부 확증 후보 BMRB 237(목표 3,000), NMRexp 적격 675,090은 배정 없어 별도 집단. 원시 FID 재처리 0.015 ppm 재현. 판정 안 봄. 핵심 권리 쟁점 nmrshiftdb2 확장 ODbL |
| 12-21 | [DCS-17·18 결정 반영: 외부 트랙·편향·검정력·기술 성과](../experiments/nmr_pilot5/external/EXTERNAL_TRACKS.md) | BMRB·NMRexp 독립 트랙 등록(미실행), 470,364 선택 편향, 91.7% 기준 검정력, TRQ·TAC 등록, 이용권 감사 분리([RIGHTS_AUDIT](../experiments/nmr_pilot5/external/RIGHTS_AUDIT.md)) | 내부 확증 검정력 0.89(Butina), BMRB 0.14. 선택은 작은 분자·입체 단순 쪽으로 기움. 반응 검증(TAC-4) 미달성 |
| 12-21 | [Track A 사전등록 A-6·A-7](../experiments/nmr_pilot5/PREREG_A.md) | 순서에 매이지 않는 겹침 평가, 아마이드 β 갈림, 선택 규칙 고정 | 개발 결과 [RESULTS_A](../experiments/nmr_pilot5/RESULTS_A.md): A-67 선택, 개발 747→763/820 |
| 12-21 | [5차 정식 내부 확증](../experiments/nmr_pilot5/confirm/RESULTS_CONFIRM.md) | X0 예약 3,000개를 동결 구성 A-67로 1회 판정. 사전등록 [PREREG_CONFIRM](../experiments/nmr_pilot5/confirm/PREREG_CONFIRM.md) | **확증 통과**: 일치 하한 93.13%, 위험 상한 2.85%, 수행률 48.3%, Butina 군집 하한 93.03%, 시드 5개 동일. nmrshiftdb2 내부 범위 한정 |
| 12-21 | [NMR 종합 기술 감사 v1.0](../experiments/NMR_AUDIT_v1.0/README.md) | 과학 보고서, 기술 명세(NCM), 수식 등록부(NEQ), 측정·불확도(VIM·GUM), V&V(NCL), 핵심 요구사항(NCR), 감사 소견(AUF). 기존 결과는 고치지 않음 | 확증 결론 유지(범위 한정). P0 3건(맹검 아님·분기 경로·측정량 정의), P1 4건. 합성 FID 시험에서 거짓 피크 결함 발견. 수치 교차 점검 52/52 |
| 12-21 | [NMR 6차 결과와 한계](../experiments/nmr_pilot6/RESULTS_AND_LIMITATIONS.md) | 6A 보존([PRESERVATION](../experiments/nmr_pilot6/PRESERVATION_REPORT.md)), 6B 정합성([PREREG_6B](../experiments/nmr_pilot6/PREREG_6B.md)→[MATH](../experiments/nmr_pilot6/MATHEMATICAL_CONSISTENCY_REPORT.md)), 6C 신호 처리([PREREG_6C](../experiments/nmr_pilot6/PREREG_6C.md)→[SIGPROC](../experiments/nmr_pilot6/SIGNAL_PROCESSING_VALIDATION.md)), 6D–6F 설계([물리](../experiments/nmr_pilot6/PHYSICS_MODEL_ROADMAP.md), [불확도](../experiments/nmr_pilot6/MEASUREMENT_UNCERTAINTY_PLAN.md), [맹검](../experiments/nmr_pilot6/BLIND_VALIDATION_PLAN.md)), [공통 요구사항](../experiments/nmr_pilot6/CORE_REQUIREMENTS_UPDATE.md) | 동결 A-67 재생성 해시 일치. 잔차 비정규, 겹침 독립 가정 기각, 판정의 숨은 상태 의존(AUF-27). 신호 처리기 미통과(자동 위상 주원인), BMRB 기준 불일치 3/12. 채택 없음, 새 소견 AUF-27–35 |

### 3.2 차수별
| 차수 | 사전등록 | 결과 | 판정 | 그 밖 |
|---|---|---|---|---|
| 1차 | [PREREG](../experiments/nmr_pilot/PREREG.md) | [RESULTS](../experiments/nmr_pilot/RESULTS.md) | 미통과 (수행률 4.5%) | [전 과정 해설·코드 해설](../experiments/nmr_pilot/WALKTHROUGH.md) |
| 2차 | [PREREG](../experiments/nmr_pilot2/PREREG.md) | [RESULTS](../experiments/nmr_pilot2/RESULTS.md) | 당시 기준 통과 (위험 0/49) | 사후 진단: 참 구조 6.6% 오배제 |
| 3차 | [PREREG](../experiments/nmr_pilot3/PREREG.md) | [RESULTS](../experiments/nmr_pilot3/RESULTS.md) | 미통과 (일치 88.4%) | 수행률 47.8% |
| 4차 | [PREREG](../experiments/nmr_pilot4/PREREG.md) | [RESULTS](../experiments/nmr_pilot4/RESULTS.md) | **통과** (일치 91.7%, 하한 90.5%, 위험 상한 4.07%) | [재현 감사](../experiments/nmr_pilot4/AUDIT.md), [엑셀 보고서](../experiments/nmr_pilot4/export/REPORT.md), [엑셀 파일](../experiments/nmr_pilot4/export/NMR4_main_B_test_results.xlsx) |

### 3.3 외부 검토 대조
| 검토 | 받은 것 | 대조 결과가 있는 곳 |
|---|---|---|
| AVF 프레임워크 v0.1, 평가기준 적격성 02 | 검증 틀 제안 | 새 체계로 만들지 않고 3차 규칙 R-D·R-E와 기준 등록부로 흡수 ([3차 PREREG](../experiments/nmr_pilot3/PREREG.md)) |
| 검토 03 | 1–4차 종합 평가 | [전 과정 보고서 8절](../experiments/NMR_PILOTS_REPORT.md) |
| 검토 04 | 분자군별 적용 범위 설계 | [보고서 8-2절](../experiments/NMR_PILOTS_REPORT.md), [결정론·씨앗 보고서](../experiments/NMR_REVIEW04_SEED_REPORT.md) |

## 4. 절차
| 일자 | 문서 | 내용 |
|---|---|---|
| 12-20 | [검증 실험 가이드북](VALIDATION_GUIDEBOOK.md) | 단계별 점검표, 원칙 14개, 양식, 실패 사례, 다른 분야로 옮기는 법 |

## 5. 아직 보고서가 없는 것
- 수요 검증(WP7 고객 인터뷰): 이 리포에 인터뷰 기록이 아직 없다
- ELISA 데모(WP6): 착수 전. 근거 커널(WP1–WP3)은 고정물 위에서 구현 완료, 실제 사례 입력 전
- NMR 5차(분자군별 적용 범위): 설계 검토만 끝남, 사용자 결정 대기

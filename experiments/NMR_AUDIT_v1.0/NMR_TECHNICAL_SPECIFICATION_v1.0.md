# AITIA NMR 기술 명세 v1.0

- 작성일 2026-12-21. 감사 대상 커밋 `38fa1a1`. 동결 기록: `experiments/nmr_pilot5/confirm/FREEZE.json` (sha256 `c60c336a…`).
- 구성 요소 ID는 `NCM-01`–`NCM-11`이다(NMR 구성 요소, docs/IDS.md 등록). 수식은 [수식 등록부](NMR_EQUATION_REGISTRY_v1.0.md)의 NEQ ID로 인용한다.
- **구현 상태 표기:**
  - **판정 구현:** 동결된 확증 경로에 들어 있다.
  - **진단 구현:** 판정 밖 진단 코드에만 있다.
  - **미구현:** 설명만 있고 코드가 없다.
  - 구현되지 않은 것을 구현된 것처럼 적지 않는다.
- **경로:** 저장소 루트 기준이다. `p1/`은 `experiments/nmr_pilot/`, `p2/`는 `experiments/nmr_pilot2/`이고, `p3/`–`p5/`도 같은 방식이다.

## 0. 전체 흐름과 구현 상태

```
[물리]  핵스핀 → FID → 스펙트럼 → 피크 목록            ← NCM-01 미구현 / NCM-03·04·05 진단 구현(판정 밖)
                                  │ (자료 기록자가 수행, 과정 기록 없음)
[자료]  nmrshiftdb2 SD: 구조 + 이동값 목록 ─────────────┐
                                                        ▼
[판정]  NCM-02 관측 기록 → NCM-05b 피크 목록화 → NCM-06 분자 표현·등가성 → NCM-07 이동 예측
        → NCM-09 오차 척도 s·문턱 T → NCM-08 짝짓기·겹침 → NCM-10 후보 판별 → NCM-11 평가·한계
```

| ID | 구성 요소 | 상태 | 주 코드 |
|---|---|---|---|
| NCM-01 | 물리 모델 | **미구현** | — |
| NCM-02 | 관측 모델 | 판정 구현(기록 필드 + 능력 표). 측정 과정 모형은 미구현 | p2/common2.py `read_records2`, p4/method_capability.json |
| NCM-03 | FID 신호 처리 | 진단 구현 | p5/external/fid_probe.py `spectrum` |
| NCM-04 | 스펙트럼 처리 | 진단 구현 | 같은 함수 |
| NCM-05 | 피크 검출 | (a) 원시 → 피크: 진단 구현 (b) 보고값 → 피크 목록: 판정 구현 | fid_probe.py `peaks` / common2.py `distinct_peaks` |
| NCM-06 | 분자 표현·등가성 | 판정 구현 | p1/common.py, p4/common4.py, p5/arules5.py |
| NCM-07 | 화학적 이동 예측 | 판정 구현(경험적) | p1/common.py `Predictor`, p3/predictor2.py, p3/common3.py `Hybrid`, p5/build5.py |
| NCM-08 | 피크 매칭·겹침 판정 | 판정 구현 | common2.py `dp_match`, common3.py `OverlapModel`, arules5.py |
| NCM-09 | 불확실성 계산 | 부분 구현(경험 오차 척도와 신뢰 한계). GUM 불확도 예산은 미구현 | build5.py, judge4.py, run_confirm.py |
| NCM-10 | 후보 구조 판별 | 판정 구현 | p1/common.py `alternatives`, p4/judge4.py `judge_one`, p5/judge5.py |
| NCM-11 | 결과 평가·한계 관리 | 판정 구현 | p4/rules4.py `validate_judgment`, p5/confirm/run_confirm.py, p5/limits.jsonl |

**환경:** Python 3.13.18, RDKit 2026.09.3, scikit-learn 1.10.0, scipy 1.18.1, numpy. 출처는 nmr_pilot5/results/inputs_sha.txt와 NMR_PILOTS_REPORT 2절이다.

---

## NCM-01 물리 모델 — 미구현

| 항목 | 내용 |
|---|---|
| 기능 | (정의만) 분자 구조와 측정 조건으로부터 스펙트럼을 물리적으로 계산 |
| 원리 | 라모어 세차, 차폐, Bloch 식, 이완, NOE (NEQ-01–NEQ-10) |
| 구현 | **없다.** 차폐(σ) 계산, 스핀 해밀토니안, 이완 모형, FID 시뮬레이터 어느 것도 판정 경로에 없다. 합성 FID 생성식(NEQ-05)은 감사 보조 시험에만 쓴다 |
| 대체물 | 경험적 이동 예측(NCM-07) + 경험 오차 척도(NCM-09) |
| 한계 | 물리적 외삽(새 원소, 새 조건, 용매·온도 효과)을 할 수 없다. 오차의 물리적 원인을 분해할 수 없다 |
| 의존성 | — |
| 재현 | 해당 없음 |

## NCM-02 관측 모델

| 항목 | 내용 |
|---|---|
| 기능 | 실측이 "무엇을, 어떤 방법으로, 어떤 조건에서" 쟀는지 기록한다. 판정이 쓰는 관측량을 정의한다 |
| 원리 | 관측량 = 보고된 ¹³C 이동값의 서로 다른 값 목록(NEQ-16). 방법 = 핵·차원·획득 방식. 조건 = 용매·온도 |
| 수식 | NEQ-16 |
| 변수 | method: {nucleus "13C", dimensionality "1D", acquisition "unknown", solvent, temperature}. observation: {assignment_used: False, …} |
| 입력 | nmrshiftdb2 SD 레코드(`Spectrum 13C …` 필드, 용매·온도 필드) |
| 출력 | (구조, 이동값 dict, method, observation) 튜플 |
| 가정 | 기록값은 같은 기준 물질 척도의 δ다(H-조건, 미검증). 획득 방식은 모름으로 둔다(FT라고 단정하지 않음, 2차 C1) |
| 구현 | `p2/common2.py read_records2` (배정 `val;mult;idx` 해석, 프로그램 표시 레코드 644개 제외). 방법 능력 표는 `p4/method_capability.json`, 조회는 `p4/rules4.py capability` |
| 검증 | 기록 검증 R-B(method.nucleus·dimensionality 존재). 확증 기록 오류 0 (R) |
| 한계 | 측정 과정(펄스, NS, 기준, 처리)을 모형화하지 않는다. 용매 미기록 92%(LIM-04). 검출 누락은 시험 선택에서 배제된다(LIM-06). 거울상 조건 확인은 "용매가 기록되어 있음"을 비키랄 조건의 대리로 쓴다(AUF-20) |
| 의존성 | RDKit SD 파서 |
| 재현 | `python p5/xcommon5.py` 계열 `load_recs`로 recs.pkl 생성(저장소 밖, sha256 `d62e8594…`) |

## NCM-03 FID 신호 처리 — 진단 구현 (판정 밖)

| 항목 | 내용 |
|---|---|
| 기능 | Bruker 1D 원시 FID를 복소 시간 신호로 조립하고 디지털 필터 지연을 보정한다 |
| 원리 | 직교 검출 신호 조립, DSP 그룹 지연 제거 (NEQ-11) |
| 변수 | TD [점], BYTORDA, DTYPA, GRPDLY [점], DECIM, DSPFVS |
| 입력 | acqus, fid (BMRB 엔트리 폴더) |
| 출력 | 복소 배열 z[n] |
| 가정 | 32비트 정수 또는 실수(DTYPA). GRPDLY가 없으면 표 값(nmrglue와 같다는 주석, **대조 안 함 U**). 정수 점 이동 |
| 구현 | `p5/external/fid_probe.py spectrum()` 앞부분 |
| 검증 | BMRB 5건 6스펙트럼의 피크 위치 재현(상대 간격, R). 합성 시험은 GD = 0 경로만(R) |
| 한계 | 소수 그룹 지연을 1차 위상으로 보정하지 않는다(크기 모드라 위치에는 무관). Varian/JEOL 형식은 지원하지 않는다 |
| 의존성 | numpy |
| 재현 | `python fid_probe.py <엔트리/13C 폴더> <13C.list 또는 -> <배정 ppm,…>` |

## NCM-04 스펙트럼 처리 — 진단 구현

| 항목 | 내용 |
|---|---|
| 기능 | 아포다이제이션, 0 채움, FFT, 크기 스펙트럼, ppm 축 |
| 수식 | NEQ-07, NEQ-12, NEQ-13 |
| 변수 | LB = 2 Hz, 0 채움 ×2, SW_h [Hz], SFO1 [MHz], O1 [Hz] |
| 출력 | (ppm 축, |S|) |
| 가정 | 위상 보정을 하지 않는다(크기 모드). 기준(SR)을 적용하지 않는다 |
| 구현 | `fid_probe.py spectrum()` |
| 검증 | 합성 시험: 고립 피크 위치 오차 ≤ 0.0016 ppm(절대 축), 디지털 분해능 0.0034 ppm (R) |
| 한계 | 크기 모드는 선폭을 넓히고 꼬리를 늘린다. DEPT 부호를 잃는다. 5 Hz 간격 쌍을 가르지 못한다(합성, R). 절대 기준이 없다(BMRB에서 2.37–2.84 ppm 오프셋) |
| 재현 | 위와 같다. 합성 시험: `python NMR_AUDIT_v1.0/synthetic_fid_check.py <작업폴더> <출력.json>` |

## NCM-05 피크 검출

### (a) 원시 스펙트럼 → 피크 (진단 구현)

| 항목 | 내용 |
|---|---|
| 기능 | 크기 스펙트럼에서 국소 최대를 찾고 잡음 문턱으로 거른다 |
| 수식 | NEQ-14, 기준 맞춤 NEQ-15 |
| 변수 | k = 8 (문턱 배수), 중복 제거 반경 0.3 ppm, 오프셋 탐색 ±6 ppm·0.01 간격·허용 0.15 ppm |
| 출력 | [(ppm, SNR′)]. SNR′ = (높이 − 중앙값)/(1.4826·MAD)로 비표준 정의 |
| 가정 | 잡음은 정규. 피크 사이 간격은 0.3 ppm 초과 |
| 구현 | `fid_probe.py peaks()`, 오프셋은 `__main__` |
| 검증 | BMRB L-Ala 3/3, D-Ala 3/3 (+미상 8.391 ppm 1개), Citrate 4/4, G6P 9/14(합쳐짐) (R). 합성: 고립 3/3, **거짓 피크 7개** (R) |
| 한계 | 오프셋을 기록값에 맞추므로 절대 위치를 검증하지 못한다(AUF-01). 높은 SNR에서 거짓 피크가 생긴다(AUF-02). 0.3 ppm 안의 실제 다른 피크를 지운다 |

### (b) 보고 이동값 → 서로 다른 피크 목록 (판정 구현)

| 항목 | 내용 |
|---|---|
| 기능 | 기록된 탄소별 이동값을 0.1 ppm으로 반올림하고 같은 값을 합친 정렬 목록 O를 만든다 |
| 수식 | NEQ-16 |
| 입력 | {원자 idx: δ} |
| 출력 | 정렬 리스트 O (길이 m) |
| 가정 | 0.1 ppm 안의 두 탄소는 실험에서도 구별되지 않았다고 본다(보수적 근사) |
| 구현 | `p2/common2.py distinct_peaks` |
| 검증 | 2차 고정 사례(20027748 등), 2차 이후 모든 판정에서 사용 (R) |
| 한계 | 정보 손실: 세기·다중도·배정. 실제 분해능(보통 < 0.05 ppm)보다 거칠다 |

## NCM-06 분자 표현과 등가성

| 항목 | 내용 |
|---|---|
| 기능 | 분자를 읽고, 적용 범위를 확인하고, 탄소를 위상 등가 등급으로 묶고, 갈릴 수 있는 등급(부분입체·아마이드)을 나눠 예측 피크 목록을 만든다 |
| 원리 | 정규 순위(동점 유지) = 위상 대칭. 동위원소 표지 시험으로 부분입체 위치를 판단한다. 아마이드 C–N 회전 장벽 |
| 수식 | NEQ-17 (환경 해시) |
| 변수 | eligible_mol: 중원자 6–25, 원소 {H, C, N, O, F, S, Cl, Br}, 형식 전하 0 |
| 입력 | RDKit Mol |
| 출력 | 예측 피크 [(값, r, s, 대표 원자, 갈림 묶음 번호)], 자격 여부, 갈림 이유 |
| 가정 | 위상 등가는 화학 등가다(비키랄 조건, 빠른 교환). 표지 시험에서 새 잠재 입체 요소가 이중 결합이거나 표지 분자의 입체 요소가 2개 이상이면 부분입체 위치로 본다. 아마이드 N(H 없음, 비방향족)이 C=O/C=S에 붙으면 N-알킬은 갈린다. A-7: 그 α 탄소에 붙은 β 탄소도 갈린다 |
| 구현 | `p1/common.py eligible_mol, env_ids, fill_by_symmetry`; `p4/common4.py heterotopic, _is_amide_N_pair, make_peaks4`; `p5/arules5.py amide_beta_pair, heterotopic5, make_peaks5` |
| 검증 | test_a5.py 12개 점검 통과(거부 사례 포함, N,N′-다이에틸유레아 등) (R). 회귀에서 뒤집힘 0 (R) |
| 한계 | 다리 고리·우리 구조(LIM-08 잔여), 느린 교환·온도 의존은 모형화하지 않는다. 동역학 가정은 미검증. `amide_beta_pair`는 등급의 첫 원자만 나머지와 비교한다(대칭 등급이면 충분하다고 보지만 증명하지 않았다, U) |
| 의존성 | RDKit `CanonicalRankAtoms(breakTies=False)`, `FindPotentialStereo` |
| 재현 | `python p5/test_a5.py` |

## NCM-07 화학적 이동 예측 (경험적)

| 항목 | 내용 |
|---|---|
| 기능 | 각 탄소의 δ̂와 적용 반경 r_used를 낸다 |
| 원리 | H-국소 전제(HOSE형): 같은 환경의 학습 이동값 중앙값(P1, r ≥ 2). r = 1이면 HGB 회귀(P2) |
| 수식 | NEQ-18, NEQ-19, NEQ-20 |
| 변수 | MAX_R 4, MIN_SUPPORT 3, MIN_R(P2) 1. HGB: absolute_error, 600회, lr 0.1, 잎 63, early_stopping False, random_state 20261221. 특징 5×48 + 8 |
| 입력 | 학습 레코드(보류·예약·제외 골격 제외), 탄소 226,370개 |
| 출력 | {원자: (δ̂ [ppm], r_used, 근거 수, 탄소 종류)} |
| 가정 | 학습 자료의 기록 조건 차이(용매 등)는 잡음으로 흡수된다. 학습·시험이 같은 출처 분포 |
| 구현 | `p1/common.py Predictor`, `p3/predictor2.py Predictor2/features`, `p3/common3.py Hybrid`, 동결 빌드 `p5/build5.py` → build5.pkl (sha256 `ba50d9d5…`, 저장소 밖) |
| 검증 | 오차 지도(보정 묶음, NEQ-21). 5시드 동일(seed_check.json). 누수 0(골격·InChIKey) (R) |
| 한계 | 물리 모델 아님(NCM-01). r = 0은 자격 밖 → 보류(LIM-05). 입체 정보 없음. 외부 분포(수용액·대사체) 성능은 미확인 |
| 의존성 | scikit-learn HistGradientBoostingRegressor, RDKit |
| 재현 | `python p5/build5.py <recs.pkl> <out.pkl> 20261221` → sha256 비교 |

## NCM-08 피크 매칭과 겹침 판정

| 항목 | 내용 |
|---|---|
| 기능 | 후보의 예측 피크 n개를 실측 피크 m개에 짝짓고, 이동 오차(M)와 필요한 우연 겹침의 확률(P)로 일치를 판정한다 |
| 원리 | 순서 보존 전사 짝짓기(DP). 겹침의 경험 확률. 순서가 어긋날 수 있으면 A-6 묶음 탐색 + Hungarian 배정 |
| 수식 | NEQ-22, NEQ-25, NEQ-26, NEQ-27, NEQ-28, NEQ-29 |
| 변수 | T = 1.9906927 (dia5), α = 0.01, Z_CAND 3.0, A6_LIMIT 50,000, 노드 한도 2,000,000, MIN_CELL 20, |d| 구간 [0.1, 0.25, 0.5, 1, 2, 4] ppm |
| 입력 | O (NCM-05b), 예측 피크(NCM-06·07), 겹침 모형(보정 묶음) |
| 출력 | {consistent, reason, M, P, merges, a6_structures, a6_limit, a6_rescued} |
| 가정 | 예측 순서 ≈ 실측 순서(dp). 겹침 쌍 독립. 이웃 쌍에서 잰 겹침 확률을 A-6의 비이웃 쌍에도 쓸 수 있다(**미검증**, AUF-04. criteria5.json `known_limits`에 이미 적혀 있는 한계다) |
| 구현 | `p2/common2.py dp_match`; `p3/common3.py OverlapModel, shared_level, d_bin`; `p5/arules5.py _cand, a6_search, consistency5` |
| 검증 | test_a5.py 단조성·거부 사례 (R). 개발·회귀에서 일치 → 불일치 뒤집힘 0 (R) |
| 한계 | M_σ와 M을 같은 T로 비교(AUF-04). s는 MAE(AUF-05). 피크 수 초과(m > n)는 바로 불일치 |
| 재현 | `python p5/judge5.py <build5.pkl> <recs.pkl> <dev|test> <요약.json> [화합물별 출력] --configs A67` (개발·회귀만. 확증 집합은 confirm/run_confirm.py가 잠금 파일로 1회만 허용) |

## NCM-09 불확실성 계산

| 항목 | 내용 |
|---|---|
| 기능 | (1) 예측 오차 척도 s(r, 탄소 종류) (2) 판정 문턱 T (3) 요약 지표의 신뢰 한계 (4) 군집 효과 보고 |
| 수식 | NEQ-21, NEQ-23, NEQ-30, NEQ-34–36 |
| 출력 | em dict, T, 하한·상한, ICC·deff·부트스트랩 구간 |
| 가정 | s는 보정 묶음 참 구조 잔차의 칸별 평균 절대값. 화합물 독립(Clopper–Pearson) |
| 구현 | `p5/build5.py`(em, T), `p3/build3.py make_smap`, `p4/judge4.py`·`p5/confirm/run_confirm.py`(구간, `boot`) |
| 검증 | 요약 JSON 값과 독립 재계산 일치(crosscheck.py, R) |
| 한계 | **GUM 의미의 측정 불확도가 아니다.** 측정값(δ_obs)의 불확도, 기준 불확도, 반올림 불확도, s의 표본 오차, T의 표본 오차를 전파하지 않는다. 상세는 [측정·불확도](NMR_MEASUREMENT_AND_UNCERTAINTY_v1.0.md) |

## NCM-10 후보 구조 판별

| 항목 | 내용 |
|---|---|
| 기능 | 참 구조에서 경쟁 후보를 자동 생성하고, 쌍마다 판정 상태를 정한다 |
| 원리 | 대안 × 대조군 판별(DCS-08). 방법 능력 표로 원리상 불가 칸을 먼저 거른다 |
| 변수 | 위치 이성질체(최대 3), 호변이성체(RDKit 열거, 최대 3), 양성자화 상태(최대 2), 거울상 |
| 판정 상태 | 가름 / 가를 수 없음(제안 대조군) / 판정 불가(참 구조도 불일치) / 보류(예측기 범위 밖) / 가를 수 없음(방법상 불가) / 보류(조건 미확인) |
| 입력 | 참 구조 Mol, 관측, 방법 |
| 출력 | 쌍 판정 목록, 판정 기록(records), 기대 판정(expect: 예측 피크를 관측으로 둔 사전 판정) |
| 가정 | 참 구조가 주어진다(후보 생성이 참 구조에서 출발, AUF-07). 후보 집합 밖의 구조는 고려하지 않는다 |
| 구현 | `p1/common.py positional_isomers, tautomers, protonation_states, enantiomer, alternatives, CONTROLS`; `p4/judge4.py judge_one`; `p5/judge5.py Config5` |
| 검증 | 확증: 가름 2,492, 가를 수 없음 2,224, 방법상 불가 71, 조건 미확인 274, 참 구조 보류(자격 밖) 496/3,000 (R) |
| 한계 | 맹검 아님. 후보 생성 범위가 좁다(고리 크기 변경·골격 재배열 없음). 거울상 조건은 "용매 기록 있음"으로 대신한다 |

## NCM-11 결과 평가와 한계 관리

| 항목 | 내용 |
|---|---|
| 기능 | 판정 기록 검증, 기준 등록부, 요약 지표(Q1–Q3/CQ1–4), 관문, 동결, 한계 레지스트리 |
| 원리 | 기록 규칙 R-A–R-E(NRL), 기준 상태 DRAFT/ACTIVE/RETIRED, 사전등록 → 동결 → 1회 판정 |
| 변수 | CQ1 하한 ≥ 0.90, CQ2 상한 ≤ 0.05, CQ3 ≥ 0.10, CQ4 보고만 |
| 입력 | 판정 기록, FREEZE.json, 잠금 파일 |
| 출력 | confirm_summary.json, limits.jsonl 항목 |
| 구현 | `p4/rules4.py validate_judgment`, `p4/criteria.json`, `p5/criteria5.json`, `p5/confirm/freeze.py`, `p5/confirm/run_confirm.py`, `p5/limits.jsonl` |
| 검증 | 4차 개발에서 R-E가 미등록 기준 인용을 실제로 거부했다(R). 확증 관문 6개 참(R). 감사 시점에 코드 해시 20개 재확인(R) |
| 한계 | criteria5.json의 OVERLAP v4·PEAKCOUNT v4는 동결 시점에 상태가 DRAFT다. 확증 뒤 ACTIVE 승격 기록이 없다(AUF-18). limits.jsonl은 사람이 쓰는 문서다. 엔진 원장 검사(RUL)와는 아직 연결되지 않았다 |

---

## 부록. 구성 요소 의존 그래프

```
NCM-02 ─► NCM-05b ─┐
NCM-06 ─► NCM-07 ─► NCM-09(s, T) ─► NCM-08 ─► NCM-10 ─► NCM-11
NCM-03 ─► NCM-04 ─► NCM-05a   (판정 경로와 연결 없음: 진단 전용)
NCM-01                         (미구현)
```

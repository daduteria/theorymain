# AITIA NMR 종합 기술 감사 v1.0 (2026-12-21)

NMR 사전 실험 1–5차, 외부 자료 조사(Track E), Track A 개발, 정식 내부 확증을 종합해 감사했다.

- 감사 대상 커밋: `38fa1a1`. 브랜치: `claude/determined-einstein-okvcgt`.
- **이번 작업에서는 기존 동결 버전과 연구 결과를 고치지 않았다.** 발견한 문제는 [AUDIT_FINDINGS](AUDIT_FINDINGS_v1.0.md)에 수정 제안과 우선순위로만 적었다.

## 문서

| 문서 | 내용 | 주요 ID |
|---|---|---|
| [NMR_SCIENTIFIC_REPORT_v1.0](NMR_SCIENTIFIC_REPORT_v1.0.md) | 배경·가설·측정 원리·자료·1–5차·통계·확증 해석·외부 자료·한계·대안 가설·주장 가능/불가 | [관측]/[이론]/[검증]/[가설] 꼬리표, BIB 참고문헌 |
| [NMR_TECHNICAL_SPECIFICATION_v1.0](NMR_TECHNICAL_SPECIFICATION_v1.0.md) | 구성 요소 11개의 기능·원리·변수·입출력·가정·구현·검증·한계·재현. 구현 상태 표기 | NCM-01–11 |
| [NMR_EQUATION_REGISTRY_v1.0](NMR_EQUATION_REGISTRY_v1.0.md) | 수식 40개. 분류(기초 물리/경험적/통계/휴리스틱), 구현 상태, 차원 점검 | NEQ-01–40 |
| [NMR_MEASUREMENT_AND_UNCERTAINTY_v1.0](NMR_MEASUREMENT_AND_UNCERTAINTY_v1.0.md) | VIM 용어 대응, 측정량 정의, 소급성, 불확도 요인, 합성 예시, 오차 전파, 역추적성, 실험실 미검증 목록 | — |
| [NMR_VERIFICATION_AND_VALIDATION_v1.0](NMR_VERIFICATION_AND_VALIDATION_v1.0.md) | V&V 7층, 주장–실험–커밋–해시–결과–문서 연결표, 동결 무결성 | NCL-01–25 |
| [NMR_TO_AITIA_CORE_REQUIREMENTS_v1.0](NMR_TO_AITIA_CORE_REQUIREMENTS_v1.0.md) | NMR 전용/분광 공통/측정 공통 분류, 7개 검토 항목, RTC·LIM·TRQ 연결, 요구사항 후보(미구현) | NCR-01–03 |
| [AUDIT_FINDINGS_v1.0](AUDIT_FINDINGS_v1.0.md) | 소견 26개, 우선순위 P0–P3, 수정 제안, 문서 간 수치 교차 감사 | AUF-01–26 |

## 감사 보조 코드와 결과 (읽기 전용, 기존 파일을 고치지 않음)

| 파일 | 하는 일 | 재현 |
|---|---|---|
| `synthetic_fid_check.py` | 알려진 주파수의 합성 FID를 fid_probe에 넣어 피크를 되찾는지 본다 | `python synthetic_fid_check.py <작업폴더(저장소 밖)> results/synthetic_fid_check.json` |
| `crosscheck.py` | 문서 수치를 결과 JSON과 대조하고, Clopper–Pearson을 재계산하고, 동결 해시를 재확인한다 | `python crosscheck.py` → `results/crosscheck_report.json`, `results/hash_manifest.json` |

- 환경: Python 3.13.18, numpy, scipy 1.18.1.
- `synthetic_fid_check.py`는 `experiments/nmr_pilot5/external/fid_probe.py`를 import한다.

## 핵심 결론 (한 줄씩)

1. 정식 내부 확증은 사전등록 기준을 지켰다: 일치 하한 93.13%, 위험 상한 2.85%, 수행률 48.26%. 범위는 nmrshiftdb2 내부, 선택 규칙 안, 후보 집합이 주어진 판별이다.
2. 판정 파이프라인에는 물리 모델과 원시 신호 처리가 없다. 예측은 경험적이고, 오차 척도는 MAE다. GUM 의미의 측정 불확도가 아니다.
3. P0 소견 3건: 맹검 아님, 분기 경로, 측정량 정의 불완전. P1 소견 4건: 조건부 판별의 조건 미강제, A-6 기준 일관성, MAE를 σ로 씀, 설계 효과 식 불일치.
4. 문서 수치 교차 점검 52/52 일치. 동결 코드 해시 20개 일치. 기존 문서 사이의 불일치 3건과 감사 초안 오류 3건을 기록했다.

## 증거 등급

CLAUDE.md 규칙 2를 따른다: C(코드 확인) / D(문서) / T(테스트 정의, 미실행) / R(실행 확인) / U(미확인, 부재 아님).

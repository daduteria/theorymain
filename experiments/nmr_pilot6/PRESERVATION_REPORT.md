# 6A 보존 보고 (PRESERVATION_REPORT)

- 작성일 2026-12-21. 지시 Track 6A. 계획: [RESEARCH_PLAN](RESEARCH_PLAN.md) 1절.
- 연결: NCL-10·24, AUF-16, DCS-12, [NMR_AUDIT_v1.0](../NMR_AUDIT_v1.0/README.md)
- **결론 (R):** 공개 원자료를 새로 내려받아 새 가상환경에서 동결 A-67을 재생성했다.
  - recs.pkl, build5.pkl, 화합물별 확증 판정(confirm_compounds.json)의 sha256이 동결값과 모두 같았다.
  - 확증 요약은 80개 필드 전부 저장소의 `confirm_summary.json`과 같았다.
  - 이 실행은 **재현 실행**이다. 새 확증이 아니다. 5차 확증 결과와 동결 파일은 고치지 않았다.
- **사용자 결정 필요:** 저장소 밖 파일의 영구 보존 위치(5절). 이용권이 확정되지 않아 원자료와 파생 모형은 저장소에도 ZIP에도 넣지 않았다.

## 1. 보존 대상과 현재 위치

| 대상 | 위치 | 해시 | 저장소 안? |
|---|---|---|---|
| A-67 코드 | `experiments/nmr_pilot5/` (build5·arules5·judge5·xcommon5, confirm/run_confirm·freeze), `nmr_pilot3·4` 의존 모듈 | git 커밋 `38fa1a1`과 그 이전 | 예 |
| 동결 기록 | `experiments/nmr_pilot5/confirm/FREEZE.json` | sha `c60c336a…`(5차 기록) | 예 |
| 판정 기준 | `criteria5.json`, 4차 기준 파일 | git | 예 |
| 확증 요약 | `confirm/results/confirm_summary.json` | git | 예 |
| 원자료 | nmrshiftdb2withsignals.sd (158,569,118 B) | `0e866883…3a0afe` | **아니오** (이용권, DCS-12) |
| 레코드 캐시 recs.pkl | 저장소 밖 임시 공간 (42,244,504 B) | `d62e8594…fba` | 아니오 |
| 모형 build5.pkl | 저장소 밖 (5,175,073 B) | `ba50d9d5…ce1` | 아니오 |
| 화합물별 확증 판정 | 저장소 밖 confirm_compounds.json (247,577 B) | `12785b79…014` | 아니오 (화합물별 자료, DCS-12) |
| 시드 민감도 모형 4개 | 저장소 밖 build5_s1–s4.pkl | 목록 파일 | 아니오 |
| 확증 실행 잠금 | 저장소 밖 CONFIRM_RAN.lock | 목록 파일 | 아니오 |
| 실행 환경 | [preservation/requirements_lock.txt](preservation/requirements_lock.txt) (pip freeze 20개, 파이썬 3.13.18) | git | 예 |

- 임시 공간 전체 목록: [preservation/scratch_inventory.json](preservation/scratch_inventory.json). 218개 파일, 약 1.05 GB. 파일마다 경로·크기·sha256을 적었다.
  - 범위: 5차 산출물(x5, a5, confirm), 외부 자료(bmrb, nmrexp, bio), 6A 재현 출력.
  - 내용은 넣지 않았다.
- 임시 공간은 세션이 끝나면 지워진다. 그래서 1절의 "아니오" 항목은 **재생성 절차로 보존**한다(2절).

## 2. 재생성 절차

스크립트: [preservation/regenerate_A67.sh](preservation/regenerate_A67.sh). 비교 도구: [preservation/compare_summary.py](preservation/compare_summary.py).

1. requirements_lock.txt로 새 가상환경을 만든다.
2. sourceforge에서 원자료를 내려받아 sha256을 확인한다. 다르면 멈춘다.
3. `load_recs`로 recs.pkl을 만든다.
4. `build5.py`를 시드 20261221로 돌려 build5.pkl을 만든다.
5. `run_confirm.py`를 **새 출력 폴더**로 돌린다. 5차 잠금 파일과 겹치지 않는다.
6. 세 파일의 sha256과 요약 전 필드를 동결값과 비교한다.

## 3. 다른 환경 재현 결과 (R)

| 항목 | 결과 | 동결값과 같은가 |
|---|---|---|
| 원자료 sha256 (오늘 새로 내려받음) | `0e866883…3a0afe` | 같음 |
| recs.pkl | 57,281 레코드, `d62e8594…fba` | 같음 |
| build5.pkl | 학습 탄소 226,370, T(dia5) 1.9906927, `ba50d9d5…ce1` | 같음 |
| confirm_compounds.json | `12785b79…014` | 같음 |
| 확증 요약 | 80개 필드 | 다른 필드 0 |
| 시간 | recs 19초, 모형 95초, 확증 1,053초 | — |

- 요약: [results/a6/repro_result.json](results/a6/repro_result.json)
- "다른 환경"의 범위: 같은 클라우드 컨테이너에서 **새 가상환경**을 만들고 원자료를 다시 내려받았다.
  - 운영체제·CPU·BLAS가 다른 기계에서는 아직 확인하지 않았다(U).
  - HGB 학습은 부동소수점 순서에 민감할 수 있다. 다른 CPU에서 build5.pkl 해시가 달라지면 판정 요약의 차이로 영향을 잰다.

## 4. 재현 중 새로 확인한 것

- **AUF-27 (6B에서 발견, 보존에 영향).** `xcommon5.splits()`의 선정 경로가 분자 객체의 입체 상태를 바꾼다.
  - 선정 경로: `eligible_mol`, `fill_by_symmetry`, `alternatives`.
  - A-67 판정은 바뀐 그 상태에 의존한다.
  - 5차의 모든 실행(Track A, 확증)은 `splits()`를 거쳤으므로 동결 결과는 이 상태로 일관된다. 재생성 절차도 `splits()`를 그대로 부른다.
  - 위험: 선정 경로를 거치지 않은 분자를 판정하면 결과가 달라질 수 있다. 새 입력, 캐시한 색인, 다른 진입점이 여기에 해당한다.
  - 개발 1,000 측정값: 예외 3건, 쌍 판정 차이 1건. 자세한 내용은 [MATHEMATICAL_CONSISTENCY_REPORT](MATHEMATICAL_CONSISTENCY_REPORT.md) 5절.
  - 보존 규칙에 한 줄을 더한다: "동결 판정을 재현할 때는 `splits()`를 거친 분자 객체를 쓴다."
- 재생성은 원자료 파일이 sourceforge에 같은 내용으로 남아 있어야 한다. 원자료가 바뀌거나 내려지면 이 절차는 멈춘다. 그래서 원자료 사본 보존이 5절의 결정 항목이다.

## 5. 보존 위치와 이용권 (사용자 결정)

| 항목 | 현황 | 제안 | 결정 |
|---|---|---|---|
| 원자료 사본 (158 MB) | 임시 공간뿐. 공개 배포처에서 같은 해시로 다시 받을 수 있음(오늘 확인) | 사용자 개인 저장소(비공개 드라이브 등)에 원본과 sha256을 보관. 공개 저장소·ZIP에는 넣지 않음 | **사용자** |
| recs.pkl·build5.pkl·confirm_compounds.json | 재생성 절차로 같은 해시를 얻음 | 재생성 절차를 보존 수단으로 삼음. 사본은 원자료와 같은 비공개 위치에 둘 수 있음 | **사용자** |
| 이용권 | nmrshiftdb2 확장 ODbL 계열. 법률 검토 대기(RIGHTS_AUDIT) | 검토 전까지 원자료·파생 모형·화합물별 판정을 공개하지 않음 | 법률 검토 |

- 이번 ZIP에는 코드·문서·요약 결과·해시 목록만 넣는다. 원자료와 모형 파일은 넣지 않는다.

## 6. 완료 조건 대조

| 완료 조건 (RESEARCH_PLAN 1절) | 결과 |
|---|---|
| 다른 환경에서 recs.pkl과 build5.pkl의 sha256이 동결값과 같다 | 충족(R). 단, "다른 환경" = 같은 컨테이너의 새 가상환경 |
| 화합물별 확증 판정을 동결 코드로 재생성해 같은 해시를 얻는다 | 충족(R) |
| 보존 위치·이용권 보고 | 보고함. 결정은 사용자에게 넘김 |

# ID 색인 (IDS)

2026-12-21 · 이 리포의 모든 ID 접두사를 한곳에 모은다. 색인이지 새 이론이 아니다(D7).

## 1. 규칙

1. **모양:** `AAA-NN`. 대문자 **세 글자 이상** 접두사, 하이픈, 숫자. 자릿수는 접두사마다 고정한다(아래 표).
2. **새 ID를 만들기 전에** 이 표에서 쓸 수 있는 접두사를 찾는다. 없을 때만 새 접두사를 추가한다. 추가하면 이 표에 한 줄을 적는다.
3. **겹침 금지:** 새 접두사는 이 표, §4 예약 목록과 겹치지 않아야 한다. 엔진 원장 번호(§3)와 make-bio-database 접두사도 포함한다.
4. **외부 ID**는 출처를 붙여 쓴다: `mbdb:DEC-0006`(make-bio-database), `m0:`(뇌과학 M0 커널), `thy:J01`(이론 v0.19 내부 ID), `biz:BR01-05`(사업 연구 v0.8 내부 ID), `org:5-3`(원문 사업계획서 절).
5. **외부 문서가 들고 온 ID:** 세 글자 이상이고 겹치지 않으면 그대로 받는다. 겹치거나 짧으면 §5처럼 바꾸고, 원래 이름은 별칭으로 남긴다.
6. **옛 짧은 ID(D3, WP3, X07 …):** 이미 쓴 문서는 고치지 않는다. 새로 쓰는 문서는 새 ID를 쓴다. 옛 ID가 있는 줄을 고칠 때는 처음 한 번 `DCS-03(D3)`처럼 둘을 함께 적는다.
7. **증거 등급**(C·D·T·R·U)과 **수요 단계 표기**는 ID가 아니라 값이다. 수요 단계는 `DMD-3`으로 쓴다(옛 D0–D5는 결정 D1–D8과 겹쳤다).

## 2. 계획·사업 ID

| 접두사 | 뜻 | 자릿수 | 범위 (현재) | 옛 ID | 정의된 곳 |
|---|---|---|---|---|---|
| `PHS` | 로드맵 단계 | 1 | PHS-1–4 | P1–P4 | ROADMAP |
| `GTE` | 단계 관문 | 1 | GTE-1–3 | G1–G3 | ROADMAP, plan/00_OVERVIEW |
| `WPK` | 작업 파트 | 1 | WPK-1–9 | WP1–WP9 | plan/ |
| `XTN` | 확장 | 2 | XTN-01–12 | X01–X12 | ROADMAP 확장표 |
| `FNC` | 고객 기능 | 1 | FNC-1–9 | F1–F9 | ROADMAP, biz:BR01-04 |
| `DCS` | 결정 (열림·내림) | 2 | DCS-01–18 | D1–D8 | DECISIONS |
| `DMD` | 수요 증거 단계 | 1 | DMD-0–5 | D0–D5 | BUSINESS_MODEL |
| `INV` | 커널 불변식 | 2 | INV-01–20 | I01–I20 | CORE_ENGINE |
| `BSL` | 비교 기준선 | 1 | BSL-0–4 | B0–B4 | CORE_ENGINE, WP5 |
| `RVS` | 원문 대비 정정안 | 1 | RVS-1–9 | R1–R9 | reviews/ORIGINAL_PLAN_ALIGNMENT |
| `ORP` | 원문 명제 | 문자 | ORP-A–L | A–L | reviews/ORIGINAL_PLAN_ALIGNMENT |
| `LDR` | ELISA 주장 사다리 | 1 | LDR-0–7 | C0–C7 | thy:51 §1, WP6 |
| `NAP` | NMR 응용 단계 | 2 | NAP-01–08 | NAPP-01–08 | AITIA NMR 응용 계획 v0.1(외부, §5) |
| `NXP` | 수치·해상도 문제 | 2 | NXP-01–10 | P01–P10 | AITIA 수치 안정성 계획 v0.1(외부, §5) |
| `NXS` | 수치·해상도 착수 단계 | 1 | NXS-0–5 | N0–N5 | 같은 문서 |
| `NXR` | 수치·해상도 시험 | 2 | NXR-01–14 | (그대로) | 같은 문서 |
| `NMP` | NMR 파일럿 차수 | 1 | NMP-1–6 | 1차–5차 | experiments/NMR_PILOTS_REPORT |
| `NRL` | NMR 판정 계약 규칙 | 문자 | NRL-A–J | R-A–R-J | engine/adapters/nmr, SCHEMA §6 |
| `LIM` | 한계 레지스트리 항목 | 2 | LIM-01–09 | (외부 문서 "LIM") | experiments/nmr_pilot5/limits.jsonl, RESEARCH_PLAN §7 (정당화 층 칸에 대응, 새 스키마 아님) |
| `RTC` | 해상도 전환 계약(FID→…→반응 모델 전환 번호) | 1 | RTC-1–6 | (외부 문서 "RTC") | experiments/nmr_pilot5/external/RTC_LIM_MAPPING.md (기존 관측 칸에 대응, 새 스키마 아님) |
| `EXI` | 외부 자료 목록 항목 | 2 | EXI-01–20 | — | experiments/nmr_pilot5/external/EXTERNAL_DATA_INVENTORY.csv |
| `TRQ` | 공통 기술 요구사항(등록만, 미구현) | 2 | TRQ-01–02 | — | docs/CORE_ENGINE.md 11절 |
| `TAC` | 기술 성과 항목(서로 근거가 되지 않게 분리) | 1 | TAC-1–4 | — | experiments/nmr_pilot5/external/EXTERNAL_TRACKS.md 6절 |
| `NEQ` | NMR 수식 등록 항목 | 2 | NEQ-01–40 | — | experiments/NMR_AUDIT_v1.0/NMR_EQUATION_REGISTRY_v1.0.md |
| `NCM` | NMR 기술 구성 요소 | 2 | NCM-01–11 | — | experiments/NMR_AUDIT_v1.0/NMR_TECHNICAL_SPECIFICATION_v1.0.md |
| `NCL` | NMR 주장–근거 연결 항목 | 2 | NCL-01–25 | — | experiments/NMR_AUDIT_v1.0/NMR_VERIFICATION_AND_VALIDATION_v1.0.md |
| `NCR` | NMR→핵심 요구사항 후보(미구현, 결정 대기) | 2 | NCR-01–03 | — | experiments/NMR_AUDIT_v1.0/NMR_TO_AITIA_CORE_REQUIREMENTS_v1.0.md |
| `AUF` | 감사 소견(수정 제안·우선순위) | 2 | AUF-01–35 | — | AUF-01–26: experiments/NMR_AUDIT_v1.0/AUDIT_FINDINGS_v1.0.md. AUF-27–35(6차, 감사 문서는 고치지 않음): experiments/nmr_pilot6/RESULTS_AND_LIMITATIONS.md 2절 |
| `BIB` | 감사 문서 참고문헌 | 2 | BIB-01–23 | B-01–23(초안) | experiments/NMR_AUDIT_v1.0/NMR_SCIENTIFIC_REPORT_v1.0.md 14절 |
| `PSB` | 6차 Track 6B 사전등록 분석 항목 | 2 | PSB-01–07 | — | experiments/nmr_pilot6/PREREG_6B.md |
| `PSC` | 6차 Track 6C 사전등록 시험·통과 조건 | 2 | PSC-01–08, PSC-11–13 | — | experiments/nmr_pilot6/PREREG_6C.md |
| `SPS` | 신호 처리 단계(FID→피크 매개변수) | 1 | SPS-1–10 | — | experiments/nmr_pilot6/SIGNAL_PROCESSING_VALIDATION.md 2절, sigproc/sigproc6.py |

## 3. 엔진 ID (`engine/`)

원장 개체 번호는 `data/ledger/namespaces.jsonl`이 정본이다. 모두 4자리다.

| 접두사 | 뜻 | 사건 |
|---|---|---|
| `CLM` | 명제 | claim.* |
| `OBS` | 관측 | obs.* |
| `EVD` | 근거 연결 | evid.add |
| `EXT` | 외부 자료(스냅샷·참조) | ext.add |
| `PRE` | 사전등록 | prereg.* |
| `PTH` | 정당화 경로 | path.* |
| `ASM` | 판정 | assess.add |
| `DEF` | 반박·무효화 | defeat.add |
| `ALT` | 경쟁 대안 | alt.add |
| `DSC` | 대안 판별 | disc.add |
| `OVR` | 보류 넘기기 | override.add |

엔진 안의 번호:

| 접두사 | 뜻 | 자릿수 | 옛 표기 | 정의된 곳 |
|---|---|---|---|---|
| `RUL` | 원장 검사 규칙 | 2 | 규칙 NN | engine/SCHEMA §4 (M0 번호 유지) |
| `FIX` | 거부·수용·기대 고정물 | 3 | 파일 번호 01–198, a1–a8, x1–x7, I01a… | engine/fixtures/ |

## 4. 예약 (쓰지 않는다)

- **make-bio-database:** PLAN, DEC, RULE, ASY, STG, IL, NEXT, SUP, TASK, DIR, PERM, SCH, EQ, CHG, ORCH (`mbdb:`를 붙여 인용)
- **M0 커널:** DEF, HYP, OBS, THEORY, ANALOGY, TERM, PROP (`m0:`를 붙여 인용. 이 중 DEF·OBS는 K0 엔진이 다른 뜻으로 쓴다)
- **원자료 내부:** thy: J01–J04, C01–C12, D01–D07 · biz: BR01–10, BH01, OP01–12, MH01– (출처를 붙여 인용)
- **일반 약어:** DOI, SHA, URL, API

## 5. 외부 문서 ID 받기 기록

| 문서 | 들고 온 ID | 처리 | 이유 |
|---|---|---|---|
| AITIA 수치 안정성·다중해상도 계획 v0.1 (2026-12-21) | P01–P10 | → `NXP-01–10` | 로드맵 P1–P4와 겹침, 두 글자 |
| 〃 | N0–N5 | → `NXS-0–5` | 두 글자 |
| 〃 | NXR-01–14 | 그대로 | 세 글자, 겹침 없음 |
| AITIA NMR 응용·후속 실험 계획 v0.1 (2026-12-21) | NAPP-01–08 | → `NAP-01–08` | 세 글자로 통일. NAP-01은 NMP-5(5차)와 같은 일 |
| 〃 | AITIA-NMR-APP-001 | 문서 이름으로만 쓴다 | ID 체계가 아님 |

두 문서의 원본은 아직 `sources/`에 넣지 않았다. 넣을지는 [DECISIONS](DECISIONS.md)의 DCS-09에서 정한다.

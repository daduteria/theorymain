# WP1 · 커널 기반

단계 P1 · 주체 Claude · 추정 3–4일 (④안이면 4–6일) · 선행: D3 결정

**v0.3 (정정안 R4):** 출발점이 아직 정해지지 않았다(D3 재검토). 이 보고서는 ①안(M0 포크) 기준으로 쓰여 있고, ④안(M0 원장 + make-bio-database `judicial/` 부품)을 쓸 때 달라지는 부분을 아래 "D3 비교"에 적었다.

## 목적
M0 커널(`awesome-galileo` 브랜치 `tools/ledger.mjs`)을 포크해서, 뇌과학 도메인 규칙을 걷어낸 **도메인 중립 원장과 검사기**를 만든다. WP2·WP3은 이 위에 사건 종류와 규칙을 더하기만 한다.

## 입력
- M0 커널: `tools/ledger.mjs`(1,096줄), `tools/test.mjs`(159줄), `fixtures/rejections/` 47개, `FLOOR.json`, `ledger/SCHEMA.md`.
  - 2026-12-19 실행 결과: 거부 47/47.
- theory 48 P03 (기록 보존), SCH 카드 대응표 (M0 `ledger/SCHEMA.md`).

## 범위

**가져온다**
- 정준 직렬화 `canon`
- 해시 사슬 `readLog`/`rootOf`, 시작 해시, `head.json` 끝 고정
- 영구 결번 카운터 `meta.json`, 번호 사전 `namespaces.jsonl`
- `apply`가 유일한 쓰기 길이라는 구조
- `replay` → `validate` → `build` 흐름, 생성 문서 보호
- 거부 말뭉치 실행기와 바닥값 래칫
- 사전등록·실행·판정 분리 (`prereg.add`, `run.add`, `prereg.judge`) → 확장 X04
- 외부 스냅샷 동결 (`ext.add`)

**걷어낸다**
- 뇌과학 태그(`DEF/OBS/THEORY/HYP/ANALOGY…`)
- 종 기본값(마우스)과 `SPECIES_GAP`
- 문헌 DOI/ISBN/read_scope 규칙, PROP 층의 분자·특성 칸
- `theory/` 산문 스캔

PROP 층의 **독립 집단 수를 구간으로 세는 방식**은 버리지 않고 WP2로 옮긴다.

**하지 않는다:** 새 기능 추가. 이 파트는 옮기기와 정리만 한다.

## 거부 사례 이식 계획
M0 47개 중 도메인 중립인 **21개**를 옮긴다.

| 분류 | M0 번호 |
|---|---|
| 번호·중복 | 01 중복 ID, 17 모르는 ID 모양 |
| 사슬·정준성 | 10, 11, 12, 13, 14, 15, 16 |
| 상태 저장 금지 | 07 |
| 전제 순환 | 04 |
| 생성 문서 손편집 | 19 |
| 수정에 이유 필수 | 21 |
| 외부 스냅샷 | 38, 39 |
| 사전등록·판정 | 42, 43, 44, 45, 46, 47 |

나머지 26개는 문헌, 종, PROP, 생물DB 결합에 묶여 있어서 옮기지 않는다. 목록은 포크 커밋 메시지에 남긴다.

## D3 비교: ① M0 포크 대 ④ M0 원장 + make-bio-database 부품

| 기준 | ① M0 포크 | ④ 조합 |
|---|---|---|
| 원장·사슬·거부 말뭉치 | 그대로 가져온다 | 같음 (M0에서) |
| 판별 `obs_compare`, 불확도 예산, 검정력 | 새로 이식하거나 다시 쓴다 | 가져온다. 테스트 20개 통과(2026-12-20 실행) |
| 같은 측정 깃발 `sameMeasurement` | WP2 `foundation()`으로 새로 쓴다 | 가져와서 `foundation()`과 대조한다 |
| 철회 재검증 `revalidation_required`, `claims.js` | WP4에서 새로 쓴다 | 가져온다. 테스트 22개 통과(2026-12-20 실행) |
| 의존성·결합 | M0 하나 | 두 코드베이스의 데이터 형식을 잇는 어댑터가 필요하다 |
| 위험 | 이미 검증된 판별 코드를 다시 만든다 | make-bio-database는 생물DB에 묶인 가정이 섞여 있을 수 있다 |

**권장 판단 방법:** WP1 착수 전에 `obs_compare.js`, `assay_audit.js`, `claims.js`가 make-bio-database의 DB 형식 없이 순수 함수로 호출되는지 확인한다(반나절). 호출되면 ④, 아니면 ①로 가고 필요한 계산만 옮긴다. 확인 결과를 DECISIONS D3에 적고 사용자가 정한다.

**④안이면 달라지는 것:** ~~`engine/vendor/biodb/`에 고정 커밋 `fb53c5f`의 해당 파일을 복사~~ → **2026-12-20 사용자 결정으로 대체:** 라이선스 확인 전까지 복사하지 않는다. `engine/adapters/biodb/biodb.mjs`가 곁에 둔 고정 커밋 사본(`BIODB_ROOT`)을 확인한 뒤 require 해 부른다. 원래 테스트는 저쪽 저장소에서 그대로 돌린다(572개 중 570 통과, 얕은 복제에서만 2개 실패).

## 산출물
```
engine/ledger.mjs          원장·검사기·생성기 (CLI: apply, check, build, read)
engine/test.mjs            거부 말뭉치 + 기대 상태 사례 실행기
engine/fixtures/rejections/  이식한 거부 사례 21개
engine/fixtures/expect/      기대 상태 사례 (WP2부터 채움)
engine/FLOOR.json
data/ledger/{log.jsonl, head.json, meta.json, namespaces.jsonl}
engine/SCHEMA.md           사건 종류와 규칙 번호표
```

## 작업 단계
- [x] 포크한 원본 커밋 해시를 기록한다 (`awesome-galileo` 9d7edbd). → `engine/ledger.mjs` 머리말, `engine/SCHEMA.md` 1절
- [x] 걷어낼 규칙과 칸을 지우고, 규칙 번호를 새로 매긴다. 옛 번호 → 새 번호 대응표를 남긴다. → 이식 규칙은 M0 번호 유지(대응 = 항등), 새 규칙 40번부터. `engine/SCHEMA.md` 4절
- [x] 21개 거부 사례를 새 사건 형식으로 옮긴다. → `engine/fixtures/rejections/` (`ported_from` 칸)
- [x] 빈 원장 + 시드 사건 몇 개로 `check`가 통과하는지 본다. → 씨앗 15사건, error 0
- [x] `test.mjs`에 기대 상태 사례(`expect/`) 실행 경로를 추가한다. WP2–WP4가 쓴다. → 기대 4·수용 5
- [x] CI 설정(M0의 `.github/workflows/check.yml`)을 옮긴다. → `.github/workflows/engine-check.yml` (GitHub Actions 54db21c 성공, R)

## 완료 조건
- `node engine/test.mjs` → 거부 21/21, 규칙마다 실제로 그 규칙에 걸리는 사례가 있다.
- `node engine/ledger.mjs check`가 시드 원장에서 통과한다.
- 도메인 단어(마우스, DOI, theory/)가 엔진 코드에 남아 있지 않다 (grep으로 확인).

## 위험
| 위험 | 대응 |
|---|---|
| 뇌과학 가정이 코드 곳곳에 숨어 있다 | 지운 규칙과 칸 목록을 명시하고 grep으로 확인한다 |
| 두 커널이 따로 진화한다 | 포크 원본 해시를 기록한다. 공통 부분(canon, 사슬)은 나중에 공유 모듈로 뺄 수 있다 |

## 결정
- **D3:** 결정됨 (2026-12-20) ④, 복사 없이 고정 커밋 참조 호출. 단계 B 결과는 [STAGE_B_REPORT](../reviews/STAGE_B_REPORT.md).
- **D2:** 엔진을 둘 리포. 새 리포가 생기기 전에는 이 브랜치 `engine/`에서 시작하고, 나중에 이력째 옮긴다.

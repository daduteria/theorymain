# 주장 원장 스키마 (Claim Ledger Schema)

버전 M0 · 2026-12-19

## 이 원장이 푸는 문제

`theory/` 의 산문은 사람이 읽기 좋지만 **어느 문장이 어느 근거에 매달려 있는지 기계가 알 수 없다.** 문단 안에서 `[OBS]`와 `[HYP]`가 섞이고, 한 문장이 두 주장을 담고, 전제가 세 문서 밖에 있다.

이 원장은 산문을 **원자 명제**로 쪼개고 각 명제에 다음을 강제로 붙인다.

| 붙는 것 | 없으면 끊기는 것 |
|---|---|
| `terms` | **단어 단위 근거** — 이 명제가 쓰는 모든 비자명 용어의 정의 |
| `premises` | **문장 단위 전제** — 먼저 참이어야 하는 명제 |
| `evidence` | **근거** — 문헌 + 그 문헌이 보여주는 것 / 보여주지 않는 것 |
| `falsifier` | **반증 가능성** — 어떤 관찰이 나오면 철회하는가 |
| `scope` | **적용 범위** — 종·조건·시간척도·측정 |

끊긴 곳은 빌드 실패다.

## 설계의 출처

이 원장의 구조는 새로 설계한 것이 아니라 `Duckiteat/SCHEMA_DATA` 의 설계 카드를 조립한 것이다. 구현(`tools/ledger.mjs`)만 이 저장소의 것이다.

| 카드 | 이 원장에서 |
|---|---|
| `SCH-0001` 의미 없는 고정 번호 | `CLM-####` · `D01` · `R102` — 이름을 바꿔도 연결이 안 끊긴다 |
| `SCH-0003` 영구 결번 · 줄지 않는 카운터 | `ledger/meta.json` · 지운 번호는 영구 결번 |
| `SCH-0017` 해시 사슬 추가 전용 장부 | `ledger/log.jsonl` · `prev`/`root` 사슬 |
| `SCH-0192` 권위는 정준 텍스트 | 키 정렬·공백 없는 직렬화. 다르면 거부 |
| `SCH-0034` 계산할 수 있는 상태는 저장하지 않는다 | **`status` 필드 없음** — 근거에서 매번 계산 |
| `SCH-0046` 원본은 기계용, 사람 문서는 생성물 | `docs/*.md` 는 생성물. 손으로 고치면 거부 |
| `SCH-0096` 번호 사전 | `ledger/namespaces.jsonl` · 모르는 번호 모양 거부 |
| `SCH-0101` 근거 수준마다 필수 칸 | `curated`/`abstracted`/`computed`/`predicted`/`asserted` |
| `SCH-0102` 모름을 칸으로 명시한다 | 모르는 칸은 비우지 않고 `null` |
| `SCH-0029` 거부 말뭉치 + 바닥값 래칫 | `fixtures/rejections/` · `FLOOR.json` |
| `SCH-0047` 읽기 깊이 | `read <ID> --depth 0\|1\|2` |

조립 모듈 기준으로는 `MOD-01`(정본 기록) + `MOD-02`(생성 문서) + `MOD-04`(시험이 무는지) + `MOD-06`(측정·근거)이다. `MOD-09`(예측 판정)는 M2, 생물DB 결합은 M1.

## 파일

| 자리 | 무엇 | 손으로 고치나 |
|---|---|---|
| `ledger/log.jsonl` | **유일한 원본.** 한 줄 = 사건 하나, 추가 전용, 해시 사슬 | 아니오 — `apply` 만 |
| `ledger/head.json` | 끝 해시 고정. 마지막 줄 변조를 잡는다 | 아니오 |
| `ledger/meta.json` | 번호 카운터. 줄지 않는다 | 아니오 |
| `ledger/namespaces.jsonl` | 번호 사전 — 모양·발급처·쪽 주소 | 예 (새 번호 모양이 생길 때) |
| `docs/CLAIMS.md` · `TERMS.md` · `REFS.md` · `STATUS.md` | 사람이 읽는 문서 | 아니오 — 생성물 |
| `fixtures/rejections/*.json` | 반드시 거부돼야 할 변조 | 예 (규칙을 더할 때 함께) |
| `FLOOR.json` | 말뭉치·규칙 수 바닥값 | 내리는 것은 눈에 보이는 커밋이어야 함 |

## 사건

한 줄은 `{seq, at, kind, payload, prev, root}` 이다.

- `prev` — 앞 줄의 `root`. 첫 줄은 `sha256("theorymain/ledger")`
- `root` — `sha256(canon({seq, at, kind, payload, prev}))`
- 줄 자체가 `canon()` 의 출력과 글자까지 같아야 한다

| 사건 | 뜻 | 필수 |
|---|---|---|
| `claim.add` | 새 명제 | `id` `text` `tag` |
| `claim.revise` | 고침 | `id` `revises`(대상 seq) **`why`** |
| `claim.retire` | 철회 — 지우지 않는다 | `id` **`why`** |
| `term.add` / `term.revise` | 용어 | `id` `term` `definition` `kind` `not` |
| `ref.add` | 문헌 등록 (`asserted` 로 시작) | `id` `title` + 모름 칸 3개 |
| `ref.promote` | 확인 결과 반영 → 근거 수준 변경 | `id` `level` + 수준별 필수 칸 |

## 명제 (`claim.add` 의 payload)

```json
{
  "id": "CLM-0012",
  "text": "한 문장. 하나의 명제만. '그리고'로 두 주장을 잇지 않는다.",
  "tag": ["HYP"],
  "source": "IH04",
  "anchor": "02_PHYSICAL_CHEMICAL_BASIS.md#29-ih04",
  "terms": ["T05", "T04"],
  "premises": ["CLM-0010", "CLM-0011"],
  "evidence": [
    { "ref": "R67", "shows": "앙상블 관점의 알로스테리", "does_not_show": "디지털 코드로 작동함" }
  ],
  "falsifier": "…이 관찰되면 그 조건에서 약화된다.",
  "scope": { "organism": "…", "timescale": "…", "measurement": "…" },
  "alternatives": ["…"],
  "notes": "…"
}
```

`status` 칸은 **없다.** 검증 상태는 근거 수준에서 계산한다 (`SCH-0034`). 데이터가 스스로 상태를 올릴 수 없다.

### 태그

| 태그 | 뜻 | 검사기가 요구하는 것 |
|---|---|---|
| `DEF` | 조작적 정의 | — |
| `OBS` | 특정 관찰·실험이 지지 | `evidence` ≥ 1, `scope.organism` |
| `THEORY` | 선행 이론·계산 모형 | `evidence` ≥ 1 |
| `HYP` | 이 연구의 통합·인과 가설 | **`falsifier`** |
| `ANALOGY` | 기능적 비교 | 상동성 부인 문구 |
| `OPEN` | 기전·최소성·검증 기준 미비 | `notes` 에 무엇이 비었는지 |
| `LIMIT` | 반례·해석 차단 | 제한 대상을 `premises` 로 연결 |

반증 조건을 쓸 수 없으면 `HYP` 로 등록하지 않는다. `OPEN` 으로 둔다.

### 계산되는 근거 판정

| 판정 | 뜻 |
|---|---|
| `no-evidence` | 근거 문헌이 하나도 없음 |
| `refs:unverified` | 식별자가 해결된 문헌이 하나도 없음 (`asserted` 등) |
| `refs:part-curated` | 일부 문헌만 식별자가 해결됨 (`read_scope` 를 따로 볼 것) |
| `refs:all-curated` | 모든 문헌의 식별자가 해결됨 (`read_scope` 를 따로 볼 것) |
| `retired` | 철회됨 |

## 근거 수준 (`SCH-0101`)

| 수준 | 필수 칸 |
|---|---|
| `curated` | `identifier` = `{db: DOI\|PMID, id, citation}` + `read_scope`. **식별자를 해결 못 하면 curated 금지** |
| `abstracted` | `basis` — 무엇에서 추론했는지 |
| `computed` | `tool` |
| `predicted` | `confidence` 0–1 |
| `asserted` | 없음 — 출처 없는 일반 지식 |

모든 문헌은 `claim_checked` · `method` · `limits` 칸을 **가지고 있어야** 한다. 모르면 `null`. 칸 자체가 없으면 거부다 (`SCH-0102`) — 빈칸과 모름을 구별할 수 있어야 하기 때문이다.

## 용어 (`term.add` 의 payload)

```json
{
  "id": "D04", "term": "내부 생성",
  "definition": "현재 새로운 외부 입력에 직접 의존하지 않는 … 형성",
  "kind": "operational",
  "not": "에너지·초기 상태·과거 경험·신체 상태로부터의 독립. P06 이 이를 차단한다",
  "measured_by": "외부 자극을 통제한 조건에서의 신경활동 기록",
  "borrowed_from": null
}
```

`not` 은 비워둘 수 없다. 이 연구의 용어 대부분은 **무엇이 아닌가** 로 경계가 잡힌다.

`kind` 는 `operational`(이 연구의 조작적 정의) · `borrowed`(기존 문헌, `borrowed_from` 필수) · `contested`(문헌에서 합의되지 않음) 중 하나다.

## 검사 규칙

`node tools/ledger.mjs check` · error 가 하나라도 있으면 종료코드 1.

| # | 규칙 | 수준 |
|---|---|---|
| 1 | ID 형식·중복·어휘 | error |
| 2 | `terms`/`premises`/`evidence.ref` 가 실재하고, 근거에 `shows`/`does_not_show` 가 있다 | error |
| 3 | 전제 그래프에 순환이 없다 | error |
| 4 | `HYP` 에 `falsifier` 가 있다 | error |
| 5 | `OBS`/`THEORY` 에 근거가 있다 | error |
| 6 | 한 명제에 두 주장이 들어 있다 | warn |
| 7 | **결번** — `status` 저장 금지. 저장하면 error | — |
| 8 | `OBS` 에 `scope.organism` 이 있다 | error |
| 9 | `ANALOGY` 에 상동성 부인이 있다 | error |
| 10 | 고아 명제 | warn |
| 11 | 선언하지 않은 용어를 본문에 쓴다 | warn |
| 12 | `source` 가 산문에 실재한다 · `anchor` 가 있다 | warn |
| 13 | 사슬: 정준 직렬화 · `seq` 연속 · `prev` 연결 · `root` 재계산 일치 | error |
| 14 | 끝 해시가 로그의 마지막 `root` 와 같다 | error |
| 15 | 카운터 > 쓰인 최대 번호 | error |
| 16 | 번호 사전에 있는 번호 모양만 쓴다 | error |
| 17 | 근거 수준별 필수 칸 | error |
| 18 | 생성물이 원본과 같다 (재생성 diff 0) | error |
| 19 | 모름 칸이 아예 빠지지 않았다 | error |
| 20 | `revise`/`retire` 에 `why` 가 있고 대상이 실재한다 | error |
| 21 | 철회된 명제를 살아 있는 명제가 전제로 쓴다 | warn |

규칙 7은 **결번**이다. 상태를 저장했다가 그것을 막으려고 규칙을 덧대는 구조였고, `SCH-0034` 에 따라 칸 자체를 없앴다. 번호는 재사용하지 않는다.

## 작업 순서

1. 산문 한 절을 고른다.
2. 문장을 원자 명제로 쪼갠다. 한 문장이 두 주장이면 두 개로 나눈다.
3. 쓰인 용어가 원장에 없으면 `term.add` 를 먼저 한다. 정의할 수 없으면 그 명제는 쓸 수 없다.
4. 근거로 걸 문헌의 **원문을 연다.** `ref.promote` 로 `claim_checked`·`method`·`limits` 를 채우고 수준을 올린다.
5. `shows` / `does_not_show` 를 따로 적는다. 이 두 줄이 과잉주장을 막는 핵심이다.
6. `HYP` 이면 `falsifier` 를 쓴다. 쓸 수 없으면 `OPEN`.
7. `ops.json` 을 만들어 `node tools/ledger.mjs apply ops.json`.
8. `node tools/ledger.mjs check` 와 `node tools/test.mjs` 가 통과하는지 본다.

## 하지 않는 것

- 식별자를 해결하기 전에 `curated` 로 올리지 않는다. 목록에 있다는 사실은 근거가 아니다.
- `curated` 는 "원문 확인"이 아니다. 어디까지 읽었는지는 `read_scope` 가 따로 적는다. 초록만 읽고 `fulltext` 를 적지 않는다.
- 반증 조건을 쓸 수 없는 명제를 `HYP` 로 등록하지 않는다.
- 기존 영구 ID(`P`/`D`/`IH`/`H`/`MEM`/`CPL`/`OP`/`LC`/`BR`/`B`/`M`/`DCS`/`E`/`S`/`Q`/`R`/`VP`/`VC`)를 삭제·재번호화하지 않는다.
- 명제를 지우지 않는다. `claim.retire` 로 사유와 함께 사슬에 남긴다.
- `log.jsonl` 을 직접 편집하지 않는다. 쓰기 길은 `apply` 하나다.

## M0 범위 밖

- **M1 분자 결합** — 명제의 용어·근거를 `make-bio-database` 의 정의항 `D\d{6}` · 관찰 `O\d{6}` 에 거는 것. 번호 사전에 자리만 등록해 두었다.
- **M2 예측 판정** — `falsifier` 를 사전등록으로 승격하고 관찰과 대조 (`MOD-09`).

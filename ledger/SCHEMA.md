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
| `prop.add` | 한 주체의 한 특성에 출처 묶기 | `id` `subject` `property` `sources` |
| `prop.revise` | 속성 고치기 | `id` `revises` `why` `set` |
| `prop.retire` | 속성 철회 | `id` `why` |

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


## 속성 — 한 분자·한 특성에 걸린 다중출처

명제 하나에 문헌 하나를 거는 것으로는 부족하다. 같은 분자의 같은 성질을 여러 문헌이
말하는데, 그것이 명제마다 흩어지면 **서로 엇갈리는 출처가 한자리에서 만나지 않는다.**
`PROP-####` 가 그 자리다.

```
{ id: "PROP-0001",
  subject: { kind: "molecule", name: "FGF8", term: null },   // term 키는 필수, 모르면 null
  property: "전측 종뇌의 국소 공급원에서 확산해 신피질 전후축 영역 정체성을 결정한다",
  notes: "...",
  species_gap: { to_human: "unknown", why: null, refs: [] },   // 필수. 아래 참조
  sources: [
    { ref: "R47",
      stance: "supports" | "contradicts" | "qualifies" | "out_of_scope",
      group: "grove-lab-uchicago" | null,      // 연구 집단. 필수 키, 모르면 null
      method_class: "in-vivo-electroporation" | null,
      organism: "마우스" | null,                // 필수 키, 모르면 null
      value: { point|low|high, unit } | null,
      shows: "...", does_not_show: "..." } ] }
```

### 왜 개수를 세지 않는가

**출처 수는 재현의 단위가 아니다.** 한 연구실에서 나온 논문 세 편은 독립 출처 세 개가
아니다. `group` 이 그것을 적는다. 집단을 모르는 출처는 이미 아는 집단 중 하나일 수도,
전부 다를 수도 있으므로 **독립 집단 수는 하나의 숫자가 아니라 구간**으로 계산된다.

| | 계산 |
|---|---|
| `independent_min` | 아는 집단 수 (모르는 것은 전부 아는 집단에 속할 수 있다) |
| `independent_max` | 아는 집단 수 + 모르는 출처 수 |

방법 종류도 센다. 같은 방법을 쓴 두 편은 그 방법의 공통 오차를 함께 가져가므로
재현으로 걸러지지 않는다. 출처가 여럿인데 방법 종류가 하나면 경고한다.

### 계산되는 판정 (저장하지 않음, SCH-0034)

| 판정 | 뜻 |
|---|---|
| `no-source` | 유효 출처 없음 (전부 `out_of_scope`) |
| `value-conflict` | **같은 단위**의 수치 구간이 겹치지 않는 출처 쌍이 있다 — 기계적으로 잡힌다 |
| `contested` | 반대하는 출처가 있다 |
| `single-source` | 출처가 하나다 |
| `single-group` | 여러 편이지만 독립 집단이 하나일 수 있다 |
| `converging` | 둘 이상의 독립 집단이 어긋나지 않는다 |

`converging` 조차 "참"이라는 뜻이 아니다. 어긋나지 않았다는 뜻일 뿐이다.

**어긋남과 비교 불가는 다르다.** 단위가 다른 두 수치는 모순이 아니라 비교가 안 되는 것이다.
`5–10배 짧다`와 `4.7 %/일`은 정상 상태 가정 아래에서만 서로 환산된다. 환산한 척 넘어가지
않도록 `incomparable` 로 따로 모으고, 판정은 바꾸지 않되 `notes` 에 이유를 요구한다.

### 침묵을 거부한다

출처끼리 어긋나는데 아무 말도 없는 것이 가장 위험하다. 그래서:

- 수치 구간이 겹치지 않는데 `notes` 가 비면 **거부** (규칙 25)
- 단위가 달라 비교되지 않는 수치를 나란히 놓고 `notes` 가 비면 **거부** (규칙 29)
- 반대하는 출처가 있는데 `notes` 가 비면 **거부** (규칙 26)
- 같은 문헌을 두 번 세면 **거부** — 출처 수 부풀리기 (규칙 23)
- `group`·`method_class`·`value` 키가 아예 없으면 **거부**. 모르면 `null` 을 쓴다 (규칙 23)

명제는 `props: ["PROP-0001"]` 로 속성을 가리킨다. `evidence` 와 `props` 는 다른 층이다 —
`evidence` 는 **이 명제가 그 문헌을 어떻게 읽었는가**, `props` 는 **그 특성을 둘러싼 출처 전체**다.
`contested` 또는 `value-conflict` 인 속성을 걸면서 명제가 그 대립을 언급하지 않으면 경고한다 (규칙 27).


## 기준 모델과 종 간극

**기준 모델은 마우스 (Mus musculus) 다.** 사람부터 만들지 않는다. 이 원장이 쌓는 문헌이
이미 마우스 중심이고, 사람에서 직접 잴 수 없는 개입 실험이 대부분이기 때문이다.

그러나 **"사람과 비슷할 것"은 전제로 깔지 않는다.** 속성마다 `species_gap` 을 적는다.

| `to_human` | 뜻 |
|---|---|
| `measured_in_human` | 사람에서 직접 쟀다 |
| `known_similar` | 사람과 비슷하다고 알려져 있다 — **`why` 필수** |
| `known_different` | 사람과 다르다고 알려져 있다 — **`why` 필수** |
| `unknown` | 모른다. 경고가 뜨지만 거부되지 않는다 |
| `not_applicable` | 종이 무관한 속성 (수학적 항등식 등) |

- `species_gap` 키가 없으면 **거부** (규칙 30)
- `known_similar`/`known_different` 라고 적고 `why` 가 비면 **거부**. 근거 없이 단정하지 않는다
- 출처의 종이 비사람 하나뿐인데 `measured_in_human` 이라고 적으면 **거부**
- 출처마다 `organism` 키도 필수다. 모르면 `null` (규칙 23)

### 왜 이렇게까지 하는가

`PROP-0007` 이 그 답이다. 마우스 모델의 급성 염증 반응이 사람과 대응하는가를 두고
**같은 데이터셋으로 정반대 결론**이 나와 있다 — `R115`(Seok 2013)는 R² 0.0–0.1 로
"무작위에 가깝다", `R116`(Takao & Miyakawa 2015)는 같은 데이터를 재분석해
스피어만 ρ 0.43–0.68 로 "매우 유의하게 상관한다". 차이는 분석 대상이었다.
`R117`(Mestas & Hughes 2004)은 기전 수준의 구체적 불일치 목록을 따로 든다.

이 정도로 갈리는 문제를 전제로 삼을 수는 없다. 그래서 칸으로 만들었다.


## 외부 DB 동결 — `EXT-##`

다른 리포의 자료를 쓰려면 **발췌해서 동결한다.** 링크로 가리키지 않는다.

```
{ kind: "ext.add",
  payload: { id: "EXT-01",
             repo: "Duckiteat/make-bio-database",
             commit: "fb53c5f4…",                      // 40자리
             path: "ledger/external/make-bio-database.json",
             sha256: "faa99dfe…",                      // 파일 바이트의 해시
             source_file: "data/db.json", extracted: {...} } }
```

- 파일 바이트가 한 글자라도 바뀌면 **거부** (규칙 31). 원본이 바뀌어도 우리가 쓴 것은
  바뀌지 않고, 바꾸려면 다시 동결해야 하며 그것은 커밋으로 남는다.
- 속성은 `subject.term` 과 `bio: [...]` 로 외부 번호를 가리킨다. 동결한 스냅샷에 없는
  번호로 결합하면 **거부** (규칙 32).
- 외부 자료에 종이 붙어 있는데 (`context.species` / `condition.species`, 정의항이면 거기
  달린 값·관찰을 따라간다) 속성의 `species_gap` 이 `unknown` 이면 **거부** (규칙 33).
  사람 파라미터에 마우스 근거를 걸어놓고 간극을 모른다고 둘 수 없다.

**비슷한 번호에 갖다 붙이지 않는다.** FGF2 는 FGF8 이 아니고, 칼모듈린은 CaMKII 가
아니며, CD8 기억세포는 CD4 가 아니다. 결합할 분자가 없으면 결합하지 않는다.


## 예측 판정 — `PRE-####` (MOD-09)

예측이 맞았는지 가리려면 **무엇이면 맞은 것인지를 결과를 보기 전에 정해야** 한다.
데이터를 본 뒤에 기준을 정하면 "맞음" 은 순환이다.

```
{ kind: "prereg.add",
  payload: { id: "PRE-0001", target: "CLM-0030" | "PROP-0005",
             kind: "computational" | "empirical",
             question: "...",
             engine: "tools/reach.mjs@1 — ...",        // computational 이면 필수
             criteria: { metric, op, threshold|low/high, margin, unit } | null,
             decision_rule: "...",                      // criteria 가 null 이면 필수
             blind: { achieved: false, why: "..." } } }

{ kind: "run.add",                                      // 실행기 출력 — 판결 칸 금지
  payload: { prereg: "PRE-0001", engine, input_sha256, output: {...} } }

{ kind: "prereg.judge",
  payload: { id, run: <실행 seq>, verdict, exploratory, why } }
```

### 네 갈래 판정 (SCH-0193 · SCH-0145)

| 판정 | 뜻 |
|---|---|
| `agree` | 기준을 만족했다 |
| `contradict` | 기준을 어겼다 |
| `undecidable` | 가를 수 없다 (관측이 수가 아니거나 동등성 여유가 없다) |
| `no_criterion` | 기준이 없다 — **통과가 아니다** |

`op` 는 `<=` `>=` `==` `between` `equivalent` 다. **`equivalent` 에는 `margin` 이 필수다** —
"차이 없음" 은 기각 실패가 아니라 동등성 여유로만 주장할 수 있다 (SCH-0193).

### 검사기가 무는 것

- 실행이 사전등록보다 앞서면 **거부** — 사슬 순서가 곧 증거다
- 실행기 출력에 `verdict`·`pass`·`supported` 같은 판결 칸이 있으면 **거부** (SCH-0113)
- `input_sha256` 이 동결한 스냅샷 해시와 맞지 않으면 **거부**
- **판정자가 적은 `verdict` 가 기준과 관측에서 다시 센 값과 다르면 거부** (규칙 37).
  이것이 핵심이다. 숫자가 어기는데 "일치" 라고 쓸 수 없다
- `blind.achieved` 가 거짓인데 `why` 가 비면 **거부**
- 가려지지 않은 예측의 판정에 `exploratory: true` 가 없으면 **거부**

### 한 세션 안에서는 가려질 수 없다

SCH-0032 는 예측하는 쪽이 검증용 관찰을 보지 못할 것을 요구한다. 예측자와 실행자가
같은 세션이면 그것은 만족될 수 없다 — 자료를 쥔 다른 쪽이 있어야 한다. 사슬 순서는
등록이 실행보다 앞섬을 증명하지만 **가려짐을 증명하지는 않는다.** 그 구별을
`blind.achieved` 로 적고, 가려지지 않은 판정은 `exploratory` 로 표시해 검증과 가른다.

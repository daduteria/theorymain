# theorymain — 내부 생성적 인지 시스템 연구

생명체가 물리화학적 상태에 정보를 기록·읽기·변환하는 기능들이 어떻게 조합·분화하여
내부 패턴 재구성, 인지, 가치 평가, 신경화학적 변화와 학습을 가능하게 하는가.

이 저장소는 **산문 이론**과 **기계가 검사하는 주장 원장**을 함께 둔다.

```
theory/              v0.7.0 산문 문서 18개. 사람이 읽는 서술
ledger/log.jsonl     주장 원장 — 유일한 원본. 추가 전용, 해시 사슬
docs/                생성 문서. 손으로 고치지 않는다
tools/               ledger.mjs (검사·생성·조회·쓰기) · test.mjs (거부 말뭉치)
fixtures/rejections/ 반드시 거부돼야 할 변조 21가지
review/              외부 비판적 검토 기록
```

## 왜 원장을 따로 두는가

산문은 읽기 좋지만 **어느 문장이 어느 근거에 매달려 있는지 기계가 알 수 없다.**
문단 안에서 `[OBS]`와 `[HYP]`가 섞이고, 한 문장이 두 주장을 담고, 전제가 세 문서 밖에 있다.

원장은 산문을 원자 명제로 쪼개고 각 명제에 **단어 단위 근거**(`terms`), **문장 단위 전제**(`premises`),
**근거**(`evidence` — 그 문헌이 *보여주는 것*과 *보여주지 않는 것*을 따로),
**반증 조건**(`falsifier`), **적용 범위**(`scope`)를 강제로 붙인다. 끊긴 곳은 빌드 실패다.

```bash
node tools/ledger.mjs check            # 21개 규칙 + 사슬 검사. error 면 종료코드 1
node tools/ledger.mjs read CLM-0012    # 명제 하나의 용어·전제·근거·반증조건
node tools/ledger.mjs build            # 생성 문서 다시 만들기
node tools/ledger.mjs apply ops.json   # 사건 덧붙이기 — 유일한 쓰기 길
node tools/test.mjs                    # 거부 말뭉치 — 검사기가 실제로 무는지
```

규칙과 필드 정의는 [`ledger/SCHEMA.md`](ledger/SCHEMA.md). 생성 문서는
[`docs/CLAIMS.md`](docs/CLAIMS.md) · [`docs/TERMS.md`](docs/TERMS.md) ·
[`docs/REFS.md`](docs/REFS.md) · [`docs/STATUS.md`](docs/STATUS.md).

## 설계의 출처

구조를 새로 설계하지 않았다. `Duckiteat/SCHEMA_DATA` 의 설계 카드를 조립했고
구현(`tools/ledger.mjs`)만 이 저장소의 것이다. 핵심 카드는
`SCH-0017`(해시 사슬 장부) · `SCH-0034`(계산할 수 있는 상태는 저장하지 않는다) ·
`SCH-0046`(원본은 기계용, 사람 문서는 생성물) · `SCH-0101`(근거 수준마다 필수 칸) ·
`SCH-0102`(모름을 칸으로 명시한다) · `SCH-0029`(거부 말뭉치). 모듈로는
`MOD-01` + `MOD-02` + `MOD-04` + `MOD-06` 이다.

## 지금 상태

> 아래 숫자는 `build` 가 채운다. 손으로 고치지 않는다. 전체는 [`docs/STATUS.md`](docs/STATUS.md).

명제 <!--n:claims-->33<!--/n-->개 · 용어 <!--n:terms-->25<!--/n-->개 ·
문헌 <!--n:refs-->108<!--/n-->개 중 식별자 해결(`curated`) <!--n:curated-->20<!--/n-->개.

**`curated` 는 "원문 확인"이 아니다.** DOI 또는 PMID 가 해소되었다는 뜻이고, 어디까지
읽었는지는 `read_scope` 가 따로 적는다. 현재 20개 전부 `abstract` 이고 **`fulltext` 는 0건**이다.
나머지 88개는 `asserted`(출처 없는 일반 지식 수준)다. 검사기는 식별자 없이 `curated` 로
올리는 것도, 읽었다고 적고 읽은 내용을 안 적는 것도 거부한다.

산문의 약 290개 영구 ID 중 22개가 원장에 올라와 있다.

## 작업 규칙

- 산문과 원장이 어긋나면 **원장을 고치고 산문을 맞춘다.**
- `ledger/log.jsonl` 을 직접 편집하지 않는다. 쓰기 길은 `apply` 하나다.
- 기존 영구 ID를 삭제·재번호화하지 않는다. 원장의 `CLM-####` 는 그 위에 얹는 더 잘게 쪼갠
  층이며 `source` 로 가리킨다.
- 식별자를 해결하기 전에 `curated` 로 올리지 않는다. 목록에 있다는 사실은 근거가 아니다.
- 초록만 읽고 `read_scope` 를 `fulltext` 로 적지 않는다.
- 반증 조건을 쓸 수 없는 명제는 `HYP` 로 등록하지 않는다. `OPEN` 으로 둔다.
- 명제를 지우지 않는다. `claim.retire` 로 사유와 함께 사슬에 남긴다.
- 검사 규칙을 더하면 `fixtures/rejections/` 에 거부 사례도 함께 더한다.
- 자세한 연구 관리 지침은 [`theory/AGENTS.md`](theory/AGENTS.md).

## 다음 (M1 · M2)

M0 커널은 틀이다. 틀만으로는 아무것도 검증되지 않는다.

1. **문헌 확인** — 관문 21편은 초록까지 끝났다 ([`PLAN.md`](PLAN.md) 의 P1 결과).
   남은 것은 본문을 열어 `read_scope` 를 `fulltext` 로 올리는 일이다.
2. **M1 분자 결합** — 명제의 용어·근거를 `Duckiteat/make-bio-database` 의 정의항
   `D\d{6}` · 관찰 `O\d{6}` 에 건다. LPS→TLR4→NF-κB 경로의 정의항 43개가 이미 있어
   `CLM-0030`~`CLM-0034` 가 바로 붙는다. 번호 사전에 자리는 등록해 두었다.
3. **M2 예측 판정** — `falsifier` 를 사전등록으로 승격하고 관찰과 대조 (`MOD-09`).
   첫 대상은 `CLM-0012`(IH04 전달량 감소)의 수치 예측.

검토와 권고는 [`review/v0.7_review.md`](review/v0.7_review.md).

## 범위 밖

구현, 코드, 사업 응용, 기존 소프트웨어 비교는 이 저장소의 범위가 아니다.
원본 통합본 v0.6(SHA-256 `ce4d03f3…`)에 보존된 AITIA 관련 절, EH01–05, VC07–08은
가져오지 않는다. 생물학적 관찰과 인공 시스템의 기능 유사성을 혼동하지 않는다.

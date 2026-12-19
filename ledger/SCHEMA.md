# 주장 원장 스키마 (Claim Ledger Schema)

버전 L0.1 · 2026-12-19

## 이 원장이 푸는 문제

`theory/` 의 산문 문서는 사람이 읽기 좋지만, **어느 문장이 어느 근거에 매달려 있는지 기계가 알 수 없다.** 문단 안에서 [OBS]와 [HYP]가 섞이고, 한 문장이 두 개의 주장을 담고, 전제가 세 문서 밖에 있다.

이 원장은 산문을 **원자 명제(atomic claim)** 로 쪼개고, 각 명제에 다음을 강제로 붙인다.

| 붙는 것 | 뜻 | 없으면 |
|---|---|---|
| `terms` | 이 명제가 쓰는 모든 비자명 용어의 정의 ID | **단어 단위 근거** 가 끊김 |
| `premises` | 이 명제가 참이려면 먼저 참이어야 하는 명제 ID | **문장 단위 전제** 가 끊김 |
| `evidence` | 이 명제를 지지하는 문헌 ID와 그 문헌이 실제로 보여주는 것 | **근거** 가 끊김 |
| `falsifier` | 어떤 관찰이 나오면 이 명제를 약화/철회하는가 | 반증 불가능한 주장이 됨 |
| `scope` | 종·조건·시간척도·측정 범위 | 과잉 일반화가 걸러지지 않음 |

`tools/validate.py` 가 이 연결을 검사한다. 끊긴 곳은 빌드 실패다.

## 산문과 원장의 관계

```
theory/*.md   ──(사람이 읽는 서술)──┐
                                    ├── 같은 내용의 두 표현
ledger/claims.yaml ──(기계가 읽는 그래프)──┘
```

원장이 **정본(canonical)** 이다. 산문과 원장이 어긋나면 원장을 고치고 산문을 맞춘다. 산문의 기존 영구 ID(P, D, IH, H, MEM, CPL, OP, LC, BR, B, M, DCS, E, S, Q, R, VP, VC)는 `AGENTS.md` 규칙대로 삭제·재번호화하지 않는다. 원장의 `CLM-####` 는 그 위에 얹는 **더 잘게 쪼갠 층** 이며, `source` 필드로 원래 ID를 가리킨다.

하나의 기존 ID가 여러 CLM으로 쪼개지는 것이 정상이다. 예: `IH04` 는 "구조에 규칙이 내재한다", "그러면 조건부 전이가 일어난다", "그러면 추가 신호량이 준다" 세 개의 독립 명제이고, 세 번째만 실질적 주장이다.

## 필드 정의

### claims.yaml

```yaml
CLM-0001:
  text: "한 문장. 하나의 명제만. '그리고'로 두 주장을 잇지 않는다."
  tag: OBS              # 아래 태그 표 참조. 복수 가능: [OBS, LIMIT]
  source: P01           # 산문의 원래 ID. 신규 명제면 null
  anchor: "01_FOUNDATIONS.md#3-기본-전제"
  terms: [D01, D15]     # terms.yaml의 ID
  premises: []          # 선행 CLM ID
  evidence:
    - ref: R20
      shows: "신피질 국소회로의 공통 패턴과 영역별 변형"
      does_not_show: "모든 영역이 동일 연산을 수행함"
  falsifier: "..."      # HYP에는 필수
  scope:
    organism: "포유류 피질"
    timescale: "ms–s"
    measurement: "세포외 기록, 조직학"
  alternatives: []      # 같은 관찰을 설명하는 경쟁 가설 CLM/서술
  status: untested      # 아래 상태 표
  notes: null
```

### 태그

산문의 태그 체계를 그대로 쓴다. 한 명제에 둘 이상 올 수 있다.

| 태그 | 뜻 | validator가 요구하는 것 |
|---|---|---|
| `DEF` | 조작적 정의 | `terms` 중 자기 자신을 정의. 근거 불필요 |
| `OBS` | 특정 관찰·실험이 지지 | `evidence` ≥ 1, `scope.organism` 필수 |
| `THEORY` | 선행 이론·계산 모형 | `evidence` ≥ 1 |
| `HYP` | 이 연구의 통합·인과 가설 | **`falsifier` 필수**, `alternatives` 권장 |
| `ANALOGY` | 기능적 비교 | `notes`에 "상동성 아님" 명시 필수 |
| `OPEN` | 기전·최소성·검증 기준 미비 | `notes`에 무엇이 비었는지 |
| `LIMIT` | 반례·해석 차단 | 어떤 CLM을 제한하는지 `premises`로 연결 |

### status

| 값 | 뜻 |
|---|---|
| `untested` | 아직 시험하지 않음 |
| `evidence-insufficient` | 시험했으나 근거 부족 |
| `indistinguishable` | 경쟁 가설과 관찰상 구별 불가 |
| `conditionally-supported` | 명시된 조건 안에서 지지 |
| `weakened` | 반대 증거 존재 |
| `out-of-scope` | 현재 연구 범위 밖 |
| `retired` | 철회. 삭제하지 않고 `notes`에 철회 사유와 날짜 |

`conditionally-supported` 로 올리려면 `evidence` 의 모든 `ref` 가 `refs.yaml` 에서 `verified: true` 여야 한다. validator가 막는다.

### terms.yaml

```yaml
D04:
  term: "내부 생성"
  definition: "현재 새로운 외부 입력에 직접 의존하지 않는 신경활동 또는 정보 표현의 형성"
  kind: operational        # operational | borrowed | contested
  source: "01_FOUNDATIONS.md#2-용어와-분석-층위"
  not: "외부 입력이 전혀 없는 상태. P06 참조"
  measured_by: "외부 자극 통제 조건에서의 신경활동 기록"
  borrowed_from: null     # kind가 borrowed면 문헌 ID
```

`not` 필드가 중요하다. 이 연구의 용어 대부분은 **무엇이 아닌가** 로 경계가 잡힌다.

### refs.yaml

`verified: false` 가 기본값이다. 원문을 직접 열어 확인하기 전에는 올리지 않는다. 확인하면 `claim_checked`(원문이 실제로 주장하는 것), `method`, `limits` 를 채운다. 목록에 있다는 사실은 근거가 아니다.

## 검사 규칙 (tools/validate.py)

| # | 규칙 | 수준 |
|---|---|---|
| 1 | 모든 ID가 형식에 맞고 중복이 없다 | error |
| 2 | `terms`/`premises`/`evidence.ref` 가 전부 실재하는 ID를 가리킨다 | error |
| 3 | `premises` 그래프에 순환이 없다 | error |
| 4 | `tag: HYP` 인데 `falsifier` 가 비었다 | error |
| 5 | `tag: OBS/THEORY` 인데 `evidence` 가 비었다 | error |
| 6 | `text` 에 ' 그리고 ' 또는 ';' 가 있어 두 명제로 보인다 | warn |
| 7 | `evidence.ref` 가 `verified: false` 인데 `status` 가 `conditionally-supported` 이상이다 | error |
| 8 | `tag: OBS` 인데 `scope.organism` 이 비었다 | error |
| 9 | `tag: ANALOGY` 인데 상동성 부인 문구가 없다 | error |
| 10 | 어느 명제도 이 명제를 전제로 쓰지 않고, 이 명제도 전제가 없다 (고아) | warn |
| 11 | `text` 에 쓰인 용어가 `terms` 에 선언되지 않았다 (용어집 대조) | warn |
| 12 | `source` 가 산문 문서에 실제로 존재하는 ID인가 | warn |

error가 하나라도 있으면 종료코드 1.

## 작업 순서

1. 산문 한 절을 고른다.
2. 문장을 원자 명제로 쪼개 `claims.yaml` 에 넣는다. 한 문장이 두 주장이면 두 개로 나눈다.
3. 쓰인 용어가 `terms.yaml` 에 없으면 먼저 정의한다. 정의할 수 없으면 그 명제는 쓸 수 없다.
4. 근거로 걸 문헌의 원문을 연다. `refs.yaml` 의 `claim_checked`/`method`/`limits` 를 채우고 `verified: true` 로 올린다.
5. `shows` / `does_not_show` 를 따로 적는다. 이 두 줄이 과잉주장을 막는 핵심이다.
6. `HYP` 이면 `falsifier` 를 쓴다. 쓸 수 없으면 아직 가설이 아니다.
7. `python3 tools/validate.py` 를 돌려 error 0을 확인한다.
8. `python3 tools/report.py` 로 커버리지를 본다.

## 하지 않는 것

- 원문 확인 없이 `verified: true` 로 올리지 않는다.
- 반증 조건을 쓸 수 없는 명제를 `HYP` 로 등록하지 않는다. `OPEN` 으로 둔다.
- 기존 영구 ID를 삭제·재번호화하지 않는다.
- 명제를 `retired` 할 때 지우지 않는다. 사유와 날짜를 남긴다.

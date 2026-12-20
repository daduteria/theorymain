# K0 원장 상태 (생성물)

> 생성물이다 — 원본은 `data/ledger/log.jsonl`. 손으로 고치지 않는다. 모든 상태는 저장하지 않고 계산한다.

## 관측

| 관측 | 근거 지위 | 종류 | 단위 | 출처 | 원천 닫힘 | 철회 |
|---|---|---|---|---|---|---|
| OBS-0001 | 실측 | measured | ppm | EXT-0004 | OBS-0001 |  |
| OBS-0002 | 가상 시나리오(결정론 계산) | hypothetical | 분자 수 | EXT-0002 | OBS-0002 |  |
| OBS-0003 | 가상 시나리오(결정론 계산) | hypothetical | 분자 수 | EXT-0002 | OBS-0003 |  |
| OBS-0004 | 가상 시나리오(확률론 계산) | hypothetical | 분자 수 | EXT-0003 | OBS-0004 |  |

## 명제

| 명제 | 유형 | 층 | 근거 상태 | 근거(종류별) | 독립 원천 |
|---|---|---|---|---|---|
| CLM-0001 | empirical | 판독값 | evidence-linked | measured 1 | 1–1 |
| CLM-0002 | hypothesis | — | evidence-linked | hypothetical 1 | 1–1 |

## 사전등록

| 사전등록 | 대상 | 가려짐 | 판정 |
|---|---|---|---|
| PRE-0001 | CLM-0002 | 아니오 | agree (탐색) |

## 외부 자료

| 번호 | 방식 | 저장소 | 커밋 | 경로 |
|---|---|---|---|---|
| EXT-0001 | snapshot | daduteria/theorymain | f3698a1 | data/ledger/ext/EXT-0001.json |
| EXT-0002 | reference | https://github.com/Duckiteat/make-bio-database | fb53c5f | examples/scenarios/gtp-regeneration-hypothetical.json |
| EXT-0003 | reference | https://github.com/Duckiteat/make-bio-database | fb53c5f | examples/scenarios/stochastic-birth-death-hypothetical.json |
| EXT-0004 | reference | nmrshiftdb2 | 받은 날 2026-12-19 | nmrshiftdb2withsignals.sd |

근거 연결 2개.

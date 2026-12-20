# 통합 엔진 MVP 개발계획서 05 확인 및 단계 A 감사

- 일자: 2026-12-20
- 대상: 사용자가 준 「AITIA 통합 엔진 MVP 개발계획서 05」(설계·착수 제안)
- 한 일:
  - 계획서의 사실 주장을 실제 저장소와 실행으로 확인했다.
  - 계획서 단계 A(WP1/D3 착수 감사)의 실행 부분을 했다. 원본 저장소에는 아무것도 쓰지 않았다.
- 증거 등급: 표마다 C/D/R/U로 적는다.

## 0. 요약
- **계획서의 사실 주장은 거의 다 맞다.** 틀리거나 보완할 것은 세 가지다(5절).
- **세 자산 모두 지금 실행된다.**
  - M0 거부 말뭉치 47/47.
  - make-bio-database 규칙 테스트 572/572. 얕은 복제에서는 2개가 실패하고, 전체 기록을 받으면 통과한다.
  - 운명 엔진 57/57. JS와 Rust 둘 다 통과했다.
  - NMR 규칙 테스트 23/23.
- **D3 ④안의 핵심 조건이 확인됐다.** `obs_compare.verdict`는 DB 없이 순수 객체로 호출된다. 그 경로의 의존성은 순수 함수 4개다.
- **계획서가 지적한 NMR 규칙의 구멍 5개는 실제로 있다.** 다섯 가지 모두 거부되지 않고 통과한다.
- **결정이 필요한 것:**
  - D3 확정.
  - make-bio-database 코드를 복사할지, 참조만 할지. 이 저장소에는 LICENSE 파일이 없다.
  - 에피네프린 기준 커밋 표기 정리.

## 1. 확인한 저장소와 커밋
| 저장소 | 커밋 | 비고 |
|---|---|---|
| `daduteria/theorymain` AITIA 브랜치 | `4b1b624` (이 감사 직전) | 작업 공간 |
| `daduteria/theorymain` `claude/awesome-galileo-ek70g8` | `9d7edbd` | M0 커널. 계획서와 WP1이 적은 커밋과 같다. 원격 브랜치 끝이다 |
| `daduteria/Aitia_first` `main` | `d8c9225` | theorymain `ed51b66` 시점 파일의 사본. 계획서 1절의 구분이 맞다 |
| `Duckiteat/make-bio-database` 기본 브랜치 | `fb53c5f` (2026-11-25) | **기존 감사 기준 커밋이 지금도 기본 브랜치 끝이다.** 차이 없음 |

실행 환경: Node v22.23.5, Python 3.13.18, RDKit 2026.09.3. make-bio-database에는 `package.json`이 없다(외부 의존성 0).

## 2. 실행한 테스트
| 대상 | 명령 | 종료 코드 | 결과 | 등급 |
|---|---|---|---|---|
| M0 거부 말뭉치 | `node tools/test.mjs` (9d7edbd를 꺼낸 사본) | 0 | 47/47, 무는 규칙 31개 | R |
| make-bio-database 규칙 테스트 | `node --test tests/*.test.mjs` | 1 → 0 | 얕은 복제: 570/572. 실패 2개는 git 기록이 필요한 시험(관리 파일 최신 여부, 분류 장부 대조). 기록을 받은 뒤 `tests/rebuild.test.mjs` 27/27 통과 | R |
| 운명 엔진 (JS) | `node tests/fate_suite.js --engine js` | 0 | Fate-Test 57/57. 확률 앙상블 3검사 포함(20 궤적, 결정론 끝 상태 포함, 원장 재생 ≤ 1e-14) | R |
| 운명 엔진 (Rust) | `node tests/fate_suite.js --engine rust` | 0 | 57/57. 저장소에 들어 있는 빌드된 wasm(`engine/rust/pkg`)으로 돌렸다. 다시 빌드하지는 않았다 | R (재빌드는 U) |
| 에피네프린 부록 4개 시나리오 | `node dbtool.mjs simulate D000051 --rate [--scenario …]` | 0 ×4 | 아래 표 | R |
| NMR 규칙 테스트 | 2·3·4차 `test_rules.py` | 0 | 고정 사례 5 + 9 + 9 = 23 통과 | R |

에피네프린을 현재 기본 브랜치 `fb53c5f`에서 다시 돌린 결과:
| 부록 값 | 재실행 |
|---|---|
| 시나리오 없음: ATP 0.05 s, GTP 0.1 s 고갈, S000005 정지 | 같음 |
| gtp-exhaustion: GTP 0.002 s 고갈, 60 s까지 계속 | 같음 |
| gtp-regeneration: cAMP 2297 | 같음 (2297.20×) |
| 질량 수지 위반 S000003 | 같음 (`AUDIT_MASS · DOMAIN_CONFLICT S000003`) |

로그: 세션 임시 폴더 `mbd/`, `m0_test.log` (리포에 넣지 않음).

## 3. 재사용 분류
| 부품 | 분류 | 근거 |
|---|---|---|
| M0 `ledger.mjs` 원장·사슬·거부 말뭉치 | **얇은 어댑터** (WP1 계획대로 도메인 중립 21개를 이식) | 실행 R. 1,096줄, 의존성 0 |
| `judicial/obs_compare.js` (`verdict`, `design`, `test`) | **그대로 호출** | 의존성: `stats.js`(없음), `reliability.js` → `model.js`, `protocol.js` → `attestation.js`, `stats.js`, `crypto`. 순수 객체 관찰 1개와 예측 표본 두 묶음으로 `verdict`를 불렀더니 DB 없이 `CONSISTENT, preferred A, power ≈ 1`이 나왔다(R). 단, `equivalence` 경로는 선언된 protocol을 요구한다(C) |
| `judicial/stats.js` | 그대로 호출 | 외부 require 없음(C) |
| `judicial/assay_audit.js` `sameMeasurement` | 그대로 호출 후보 | export 확인(C). 호출 실험은 안 했다(U) |
| `core.js` `simulateRate`, `dbtool simulate --rate` | **CLI로 호출** | `compiler/rate_ir.js`, `model.js`, `vocab.js`와 `data/db.json`이 필요하다. 저장소를 통째로 고정해서 CLI로 부르는 편이 낫다 |
| `orchestrator.js`, `engine/fate_engine.js` | CLI 또는 고정 사본으로 호출 | orchestrator는 compiler, engine, judicial 10개 이상을 require한다. 파일 하나만 복사하면 안 된다는 계획서 4절 지적이 맞다 |
| 공간 엔진 `engine/devs_scheduler.js`, `fv_solver.js` | **없음** | 현재 트리에 없다. README 100행에만 남아 있다. 계획서 지적이 맞다. 첫 통합에는 필요 없다 |
| NMR `rules4.py` | 얇은 어댑터 + **반례 5개 추가 필요** | 4절 |

## 4. NMR 규칙의 구멍 (계획서 6절 주장 확인)
통과하는 고정 사례(`positional_separated.json`)를 하나씩 변조해서 `validate_judgment`에 넣었다.
| 변조 | 결과 |
|---|---|
| 등록되지 않은 `method_id` | 통과 (거부되지 않음) |
| `method_id`는 1D-13C인데 핵종 1H, 차원 2 | 통과 |
| 정의되지 않은 판정 결과(`"아마도"`) | 통과 |
| `assignment_used` 누락 | 통과 |
| 관련 없는 기준만 인용(예측기·겹침 기준 없음) | 통과 |

**확인: 다섯 가지 모두 실제 구멍이다(R).**
- 4차 판정 기록 35,040개는 판정 코드가 직접 만든 것이라, 이 구멍 때문에 생긴 잘못된 기록은 없다. 다만 외부 입력을 받는 커널에서는 막아야 한다.
- 계획서 말대로 기존 결과는 소급해서 고치지 않는다. 통합 단계(B·D)에서 규칙과 거부 사례를 함께 더한다(CLAUDE.md 규칙 5).

## 5. 계획서에서 틀리거나 보완할 점
1. **에피네프린 기준 커밋 `8ac7dea`는 기본 브랜치에 없다.** 곁가지 `ccr-e6bcc1a4-tuedts`에만 있다. 대신 현재 기본 브랜치 `fb53c5f`에서도 같은 값이 나왔으므로, 앞으로는 `fb53c5f`를 기준으로 삼자고 제안한다. 기존 문서(ROADMAP, ORIGINAL_PLAN_ALIGNMENT)의 `8ac7dea` 표기는 틀린 것은 아니고 출처가 곁가지라는 점만 덧붙이면 된다.
2. **make-bio-database에 LICENSE 파일이 없다.** 계획서 4절의 "귀속·라이선스 확인 후 복사"는 지금 조건을 충족하지 못한다. 저장소 소유자(`Duckiteat`)와 AITIA 저장소(`daduteria`)가 같은 사람이나 조직인지, 복사를 허락하는지 사용자 확인이 필요하다. 그 전에는 **복사하지 않고 고정 커밋을 참조해 호출**하는 방식이 안전하다.
3. **"기존 감사 문서상 테스트 42개"와 지금 572개**는 범위가 다르다. 42개는 판별·관측 20개와 주장·철회 22개로, 기존 감사가 고른 일부다. 572개는 전체 규칙 테스트다. 둘을 같은 지표로 쓰지 않는다.

그 밖의 주장(9d7edbd, 47개, 21개 이식 계획, obs_compare 의존성, 공간 엔진 부재, Aitia_first 커밋 구분, 23개 테스트, 4차 지표 해석)은 모두 맞다.

## 6. D3 조합안 판단
- **④안(M0 원장 + make-bio-database 부품)을 권장한다.** 근거는 다음과 같다.
  - 핵심 부품인 판별 `obs_compare`가 DB 없이 호출된다(R).
  - 세 자산 모두 지금 테스트가 통과한다(R).
  - 언어가 Node로 같고, 외부 의존성이 0이다.
- 남은 조건:
  - 라이선스·귀속 확인(5절 2). 확인 전에는 참조 호출만 한다.
  - `equivalence` 경로가 요구하는 protocol 선언을 K0의 사전등록과 어떻게 맞출지 정해야 한다(설계 결정).
- **D3를 확정하는 것은 사용자 결정이다.** 이 문서는 권장만 한다.

## 7. 다음 작업 범위 (단계 B, 제안)
| 할 일 | 완료 조건 |
|---|---|
| `engine/`에 M0 원장을 포크하고 도메인 중립 거부 사례 21개 이식 (WP1) | 21/21 거부, 바닥값 래칫 |
| OBS 사건에 kind(measured/simulated), 출처, 파생, 단위, 조건, 실행 버전 | 시뮬레이션을 실측으로 올리려는 사례 거부(I14) |
| 입력 계약 검사기 + NMR 구멍 5개를 고정 반례로 | 5개 모두 거부 |
| make-bio-database를 고정 커밋 `fb53c5f`로 참조, `obs_compare.verdict`와 `simulate --rate` CLI를 어댑터로 호출 | 같은 입력으로 같은 출력, 호출 기록에 커밋·입력 해시 |

판정을 보류했다고 실패가 아니고, 계산이 성공했다고 전제가 적격한 것도 아니다(결과 ≠ 전제 자격).

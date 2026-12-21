# E4: 생화학 연결 지도 (BMRB → ChEBI → Rhea → UniProt → SABIO-RK)

- 작성: 2026-12-21. 계획: [EXTERNAL_RESEARCH_PLAN.md](EXTERNAL_RESEARCH_PLAN.md) E4. 코드: [bmrb_bio_links.py](bmrb_bio_links.py). 요약: [results/bmrb_bio_links.json](results/bmrb_bio_links.json), [results/rhea20249.tsv](results/rhea20249.tsv).
- **읽는 법:** 여기서 "연결된다"는 식별자가 이어진다는 뜻이다. 실제 반응을 관측했다는 뜻도, 동역학 시뮬레이션을 검증했다는 뜻도 아니다. 이 문서의 어떤 연결도 근거 지위를 올리지 않는다(theory 42, 엔진 규칙 44·45).
- 상업 이용이 막힌 자료(SABIO-RK 비상업, NP-MRD CC BY-NC, HMDB 허가 필요)는 권리를 확보하기 전에는 제품 개발용 자료에 넣지 않는다. 이번에는 접근성과 라이선스만 봤다.

## 1. 전체 연결 수 (BMRB bmse 3,409건 기준, R)

| 단계 | 방식 | 수 | 메모 |
|---|---|---|---|
| BMRB → ChEBI | BMRB가 적어 둔 ChEBI 번호(`Chem_comp_db_link`) | 679 | 링크가 있는 기록 2,863 중. 나머지는 PubChem·KEGG·EU-OPENSCREEN 등 |
| BMRB → Rhea (a) | 위 ChEBI 번호가 Rhea 참여 물질 번호와 그대로 같음 | 102 | |
| BMRB → Rhea (b) | InChIKey 앞 25자(연결 + 입체, 양성자화 표시 제외)가 같은 ChEBI 항목이 Rhea에 있음 | 886 | |
| BMRB → Rhea (c) | InChIKey 앞 14자(연결 구조만, 입체 무시) | 981 | 입체를 버리므로 L/D가 섞인다. 탐색용 |
| (b)로 닿는 Rhea 반응 | | 11,111 / 19,005 | 물·ATP 같은 보조 인자가 많은 반응을 끌어온다. 반응 수 자체는 의미가 작다 |
| eligible_mol 고유 키 중 (b) 연결 | | 514 / 2,601 | |

**(a)가 작은 이유 (R):** Rhea는 pH 7.3의 주 미세종(쌍성이온·음이온)으로 반응을 적는다. BMRB는 중성형 ChEBI 번호를 적는다. 예: L-Ala는 BMRB가 CHEBI:16977(L-alanine)을 적고, Rhea는 CHEBI:57972(L-alanine zwitterion)를 쓴다. 16977은 Rhea에 0건, 57972는 129건 나온다. 번호를 그대로 맞추면 102건, 키로 맞추면 886건이다. 키로 맞추면 형태 차이를 지운다(RTC-5 정보 손실, [RTC_LIM_MAPPING.md](RTC_LIM_MAPPING.md)).

## 2. 첫 사례: RHEA:20249 (L-alanine = D-alanine)

```
bmse000028 L-Ala ─(ChEBI 16977, 키 QNAYBMKLOCPYGJ-REOHCLBHSA-N)─┐
                                                                 ├─ 키 앞 25자 같음 → CHEBI:57972 L-alanine zwitterion ─┐
bmse000994 L-Ala (13C 배정 없음, 700 MHz)  ─────────────────────┘                                                      │
                                                                                                    RHEA:20249  L-alanine = D-alanine
bmse000236 D-Ala ─(ChEBI 15570, 키 QNAYBMKLOCPYGJ-UWTATZPHSA-N)── 키 앞 25자 같음 → CHEBI:57416 D-alanine zwitterion ──┘   EC 5.1.1.1
                                                                                                         │
                                                              UniProt: 20,121 단백질(검토 379), release 2026_04
                                                              예: P0A6B4 (E. coli K12, alr), P10724 (G. stearothermophilus)
                                                                                                         │
                                                              SABIO-RK: 조회 실패(U). 비상업 전용 → 제품 개발 자료 제외
```

| 확인 항목 | 결과 | 등급 |
|---|---|---|
| Rhea 반응식, 참여 물질, EC | `RHEA:20249  L-alanine = D-alanine  CHEBI:57972;CHEBI:57416  EC:5.1.1.1  Enzymes 20121` | R (REST tsv) |
| ChEBI 형태 | 57972 = L-Ala 쌍성이온(pH 7.3 주종), 57416 = D-Ala 쌍성이온, 16977·15570 = 중성형. 표준 InChIKey는 중성형과 쌍성이온형이 같다 | R (ChEBI API) |
| UniProt | 총 20,121, 검토 379(내려받은 500행 중 검토 379, 미검토 121) | R |
| BMRB 13C (100 mM, D2O, pH 7.4) | L: 53.2 / 178.56 / 18.83, D: 53.201 / 178.584 / 18.852 ppm. 차 ≤ 0.03 ppm, 모호성 코드 1 | R |
| 원시 재처리 | L: 18.845 / 53.203 / 178.567, D: 18.855 / 53.201 / 178.584 ppm | R |
| SABIO-RK 속도 상수 | REST가 새 웹앱(HTML)을 돌려줌. 수 미확보 | U |

**해석 (해상도 한계 사례, LIM-09):**
- 반응물과 생성물의 13C 스펙트럼이 같다. 비키랄 용매의 1D NMR로는 이 반응이 일어났는지 볼 수 없다. 4차 엔진도 두 후보를 가를 수 없다(같은 InChIKey 앞 14자). 엔진에 넣는다면 ALT "거울상 이성질체" + DSC `result` = 가를 수 없음으로 적는 경우다.
- 가르려면 다른 관측이 필요하다: 키랄 이동 시약이나 키랄 용매 NMR, 키랄 HPLC, D2O에서 α-H 교환(라세미화 기전 추적). 이번 자료에는 없다.
- 두 BMRB 기록은 **따로 준비한 시료를 따로 측정**한 것이다. 반응을 측정한 것이 아니다.
- 원시에서 D-Ala 8.391 ppm 미상 피크(SNR 11)가 보였다. 기록 목록에는 없다. 불순물인지 잡음인지 U.

## 3. 자료원별 접근성과 권리 (요약, 자세한 것은 [SOURCE_RIGHTS.csv](SOURCE_RIGHTS.csv))

| 자료원 | 접근 | 라이선스 | 제품 개발 자료에 넣나 |
|---|---|---|---|
| ChEBI | API·FTP 됨 | CC BY 4.0 | 가능(출처 표시) |
| Rhea | REST 됨, 웹페이지 403 | CC BY 4.0, 상업 허용 명시 | 가능(출처 표시) |
| UniProt | REST 됨 | CC BY 4.0 | 가능(출처 표시) |
| SABIO-RK | REST가 HTML 앱으로 바뀜 | 비상업 전용(옛 약관), 상업은 HITS 별도 계약 | **권리 확보 전 제외** |
| NP-MRD | 조사 안 함 | CC BY-NC 4.0 | **권리 확보 전 제외** |
| HMDB | 403(이 환경) | 상업 이용 허가 필요 | **권리 확보 전 제외** |

## 4. 다음에 필요한 것
- 형태(쌍성이온·음이온) 차이를 지우지 않는 연결: ChEBI 온톨로지의 `is conjugate acid/base of` 관계로 잇기. 이번에는 InChIKey 앞 25자로 대신했다.
- 반응을 실제로 관측한 NMR 자료(시간 경과 측정). BMRB 대사체에는 단일 물질 기록만 있다.
- 동역학 자료는 권리 확보 뒤에.

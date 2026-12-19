# 내부 생성적 인지 시스템 — 뇌과학 이론 연구 모듈 v0.7.0

2026-12-19 KST

이 문서군은 이전 통합 Markdown v0.6을 뇌과학 중심의 독립 연구 모듈로 분리한 것이다. AITIA 사업 응용과 기존 코드 비교는 별도 연구 경로에서 다룬다. 원본 통합본은 변경하지 않았다.

**핵심 연구 질문:** 물리화학적 상태를 통해 정보를 저장·읽기·변환하는 생명체의 다양한 기능이 어떻게 조합·분화되어 내부적인 패턴 재구성, 인지, 가치 평가, 신경화학적 변화와 학습을 가능하게 하는가?

## 읽는 순서와 정보의 구분

물리화학 → 저장 기질/처리 연산 → 다중 결합 → 국소 자율성 → 진화·발달 → 현대 뇌 영역 → 내부 생성 ↔ 가치·정서 ↔ 가소성 → 통합 이론. 이 화살표는 논리적 조사 경로이지 실제 진화 연대표나 고정 인과 경로가 아니다.

저장 기질(MEM), 연산(OP), 결합(CPL), 구조(B), 형성(E/IH), 인지(H), 검증(LC/BR/VC)은 서로 다른 분석축이다. 하나가 다른 하나의 근거 없이 대체되지 않는다.

## 문서 인덱스

| 문서 | 역할 |
|---|---|
| [01_FOUNDATIONS.md](01_FOUNDATIONS.md) | 연구 목표, 대전제, 정의·증거 구분 |
| [02_PHYSICAL_CHEMICAL_BASIS.md](02_PHYSICAL_CHEMICAL_BASIS.md) | 물리화학, 분자 구조, 전달량 IH04 |
| [03_MEMORY_SUBSTRATES.md](03_MEMORY_SUBSTRATES.md) | 저장 방식 MEM01–14 |
| [04_PROCESSING_OPERATIONS.md](04_PROCESSING_OPERATIONS.md) | 선별·변환·증폭·억제 등 OP01–14 (새 연구 축) |
| [05_COUPLING_AND_EMERGENCE.md](05_COUPLING_AND_EMERGENCE.md) | 복수 단위 연산, CPL01–15, IH05 |
| [06_LOCAL_AUTONOMY.md](06_LOCAL_AUTONOMY.md) | 면역계·말초·장신경·원시 모티프 IH03 |
| [07_EVOLUTION_DEVELOPMENT.md](07_EVOLUTION_DEVELOPMENT.md) | 원형의 재사용, 진화·발달 IH01–02 |
| [08_BRAIN_REGIONS.md](08_BRAIN_REGIONS.md) | 뇌 구조 B01–16, 입력·출력·조절 |
| [09_ENDOGENOUS_COGNITION.md](09_ENDOGENOUS_COGNITION.md) | 내부 생성·통찰 H01–04 |
| [10_AFFECT_NEUROMODULATION.md](10_AFFECT_NEUROMODULATION.md) | 가치·신경조절·정서 H05–09 |
| [11_PLASTICITY.md](11_PLASTICITY.md) | 가소성·메타가소성 H10–11 |
| [12_INTEGRATED_THEORY.md](12_INTEGRATED_THEORY.md) | 이종 처리 H12, 통합 모델 및 한계 |
| [13_LOGIC_AND_BRIDGES.md](13_LOGIC_AND_BRIDGES.md) | LC01–36, BR01–18, 교차 인덱스 |
| [14_VALIDATION.md](14_VALIDATION.md) | 가설을 검증하는 조건과 방법 |
| [15_RESEARCH_LOG.md](15_RESEARCH_LOG.md) | Q01–47, 다음 연구, 변경 이력 |
| [16_LITERATURE.md](16_LITERATURE.md) | R01–108 및 문헌 카드 |
| [AGENTS.md](AGENTS.md) | 향후 Codex 이관 시 연구 관리 규칙 |

## 가설 소유 문서 (문구를 수정할 기준 위치)

| 가설 ID | 원본 명제의 위치 | 검증 연결 |
|---|---|---|
| IH01·02 | [07](07_EVOLUTION_DEVELOPMENT.md) | LC18–21, BR09–10, VC01–02 |
| IH03 | [06](06_LOCAL_AUTONOMY.md) | LC04·17, BR08, VC02 |
| IH04 | [02](02_PHYSICAL_CHEMICAL_BASIS.md) | LC09–10, BR04, VC03 |
| IH05 | [05](05_COUPLING_AND_EMERGENCE.md) | LC11–16, BR05–07, VC04 |
| H01–04 | [09](09_ENDOGENOUS_COGNITION.md) | LC23–26·36, BR12–14·18, VC05 |
| H05–09 | [10](10_AFFECT_NEUROMODULATION.md) | LC27–31, BR14–16·18, VC06 |
| H10–11 | [11](11_PLASTICITY.md) | LC32–33, BR16–17, VC06 |
| H12 | [12](12_INTEGRATED_THEORY.md) | LC21–22·34, BR10–11 |

개별 가설은 소유 문서에서 독립 헤딩으로 관리한다. 각 ID가 별도 파일로 물리적으로 분리될 필요가 생기면 기존 ID를 유지하여 하위 문서로 이동하고 이 표를 갱신한다. LC/BR은 공통 연결 장부, R은 공통 문헌 장부로 관리한다.

## 관리 규칙

1. 신규 논문·관찰은 해당 주제 모듈과 문헌 장부에 기록한다.
2. 증거 수준과 한계, 연결하는 명제 및 반례를 함께 명시한다.
3. 문서의 내용을 바꿀 때 관련 LC/BR·질문·연구 이력을 필요한 경우 함께 갱신한다.
4. 원문 참조 번호와 ID는 바꾸지 않는다. 개념·경로가 변경되면 개정 전 주장과 변경 이유를 기록한다.
5. 현재는 구현하지 않는다. 생물학적 관찰과 인공 시스템의 기능 유사성을 혼동하지 않는다.

## 이관 및 보존

- 원본: INTERNAL_GENERATIVE_COGNITION_v0.6.md, 2,282행, SHA-256: ce4d03f3d76f71fe94b88fc7b3afc0eefe1fcb1dacf2f597a6e3512fcd09ebf6
- AITIA 전용 A0절의 적용·제품 비교, EH01–05, VC07–08, 이전 두 소프트웨어 비교/이관 지시는 원본 통합본에 남긴다. 사업 가설을 뇌과학 가설로 불러오지 않는다.
- 일반 검증 방법과 VC01–06, R104–108은 뇌과학 연구에 필요한 범위로 이관했다. 과거 문맥이 들어있는 일부 발췌(역사적 비교 및 완료 조건)는 현재 수행 의무가 아니다.
- 신규 OP01–14는 작업용 기능 분류다. 신규 실험 또는 문헌 검증을 완료했다는 의미가 아니다.
- 전체 통합본의 핵심 생물학 가설과 기존 근거·논리 ID는 유지했다. 주제별 분리본은 과거 문서의 완전한 복제본이 아니며, 범위 밖 텍스트 및 중복 안내는 통합본에서 찾는다.
- 이 문서군의 Markdown 내부 상대 링크는 폴더 또는 ZIP 해제 후 같은 디렉터리에 두고 사용하는 것을 권장한다.

### 원본 범위 추적

| 모듈 | 원본 v0.6 행(1부터 시작, 양끝 포함) |
|---|---|
| [01_FOUNDATIONS.md](01_FOUNDATIONS.md) | 217–277, 798–895 |
| [02_PHYSICAL_CHEMICAL_BASIS.md](02_PHYSICAL_CHEMICAL_BASIS.md) | 898–918, 1097–1131, 156–165 |
| [03_MEMORY_SUBSTRATES.md](03_MEMORY_SUBSTRATES.md) | 984–1092, 678–696 |
| [04_PROCESSING_OPERATIONS.md](04_PROCESSING_OPERATIONS.md) | 919–966 |
| [05_COUPLING_AND_EMERGENCE.md](05_COUPLING_AND_EMERGENCE.md) | 278–380, 166–173 |
| [06_LOCAL_AUTONOMY.md](06_LOCAL_AUTONOMY.md) | 1134–1310, 1410–1412 |
| [07_EVOLUTION_DEVELOPMENT.md](07_EVOLUTION_DEVELOPMENT.md) | 1311–1407 |
| [08_BRAIN_REGIONS.md](08_BRAIN_REGIONS.md) | 967–983, 1417–1685, 1704–1775 |
| [09_ENDOGENOUS_COGNITION.md](09_ENDOGENOUS_COGNITION.md) | 1782–1810 |
| [10_AFFECT_NEUROMODULATION.md](10_AFFECT_NEUROMODULATION.md) | 1811–1845, 1686–1703, 1924–1942 |
| [11_PLASTICITY.md](11_PLASTICITY.md) | 1846–1859 |
| [12_INTEGRATED_THEORY.md](12_INTEGRATED_THEORY.md) | 1860–1923, 717–737, 1943–1952, 1974–1993, 1996–2013 |
| [13_LOGIC_AND_BRIDGES.md](13_LOGIC_AND_BRIDGES.md) | 381–677, 697–716 |
| [14_VALIDATION.md](14_VALIDATION.md) | 58–82, 85–95 |
| [15_RESEARCH_LOG.md](15_RESEARCH_LOG.md) | 2261–2282 |
| [16_LITERATURE.md](16_LITERATURE.md) | 2130–2260, 770–790, 207–211 |

그 외 연구 질문은 15번 문서에서 원문 행을 직접 참조하며, 검증용 VP 표는 과학 연구 맥락에 맞춰 제한적으로 재작성한다.

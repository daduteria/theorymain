# NMR 사전 실험 전 과정 해설

2026-12-20 · 이 문서는 사전 실험을 **어떻게 만들고 어떻게 돌렸는지** 처음부터 끝까지 적는다. 쓴 언어와 도구를 하나씩 설명하고, 코드는 모든 줄을 덩어리별로 해설한다. 결과 자체는 [RESULTS.md](RESULTS.md), 판정 기준은 [PREREG.md](PREREG.md)에 있다.

## 목차
0. 한눈에 보는 흐름
1. 배경 개념 (NMR, 예측, 판정)
2. 쓴 언어·형식·도구
3. 실제로 친 명령 순서
4. 데이터 형식 해설 (SDF, molfile, nmrshiftdb2 칸)
5. `common.py` 해설
6. `build.py` 해설
7. `judge.py` 해설
8. `extra_figs.py` 해설
9. 숫자가 어디서 나왔나
10. 내가 내린 설계 판단과 이유
11. 알려진 약점과 버그 가능성

---

## 0. 한눈에 보는 흐름

```
[1] 사전등록 작성·커밋 (판정 기준을 먼저 고정)
      ↓
[2] 환경 준비: Python 가상환경, RDKit·NumPy·Matplotlib 설치
      ↓
[3] 데이터 받기: nmrshiftdb2 (58,187 분자, 158 MB), 해시 기록
      ↓
[4] build.py
      읽기 → 골격별로 묶기 → 무작위로 보정 1,000 / 주 시험 20 / 확장 300 고르기
      → 나머지로 예측기 학습 → 보정 묶음으로 오차 지도와 문턱 T 계산 → pickle 저장
      ↓
[5] 사전등록 "변경" 절에 구현상 해석 1건 기록·커밋 (시험 판정 전)
      ↓
[6] judge.py
      시험 화합물마다 대안 생성 → 예측 → 자격 심사 → 일치 통계 M → 쌍 판정
      → JSON 결과, 요약, 그림
      ↓
[7] extra_figs.py: 설명용 그림 4장
      ↓
[8] RESULTS.md 작성 → 커밋·push
```

커밋 순서: `9eca372`(사전등록) → `b905676`(코드 + 변경 기록, 판정 전) → `46d7e07`(결과). 판정 기준이 결과보다 먼저 저장소에 들어갔다는 것을 git 이력이 보여 준다.

---

## 1. 배경 개념

### 1.1 13C NMR과 화학적 이동
- 분자를 강한 자기장에 넣고 전파를 쏘면, 탄소-13 원자핵이 특정 주파수에서 공명한다.
- 공명 주파수는 그 탄소 주변의 전자 환경에 따라 조금씩 다르다. 이 차이를 기준 물질(TMS)에 대한 백만분율로 적은 것이 **화학적 이동**(단위 ppm)이다.
- 대략적인 위치: 알킬 탄소 0–50 ppm, 산소에 붙은 탄소 50–90, 방향족·이중결합 100–160, 카보닐 160–220.
- 13C 스펙트럼은 탄소마다 막대 하나로 단순화할 수 있다. 이 실험의 그림이 그 막대 그림이다.

### 1.2 배정과 대칭
- **배정:** 어느 막대가 분자의 어느 탄소인지 짝지은 것. nmrshiftdb2는 이 짝을 원자 번호로 적어 둔다.
- **대칭:** 분자 안에서 환경이 똑같은 탄소들은 같은 위치에 막대 하나로 나온다. 예를 들어 para 치환 벤젠은 방향족 탄소 6개가 4종류뿐이라 막대가 4개다. meta 치환이면 6개가 다 달라 막대 6개다.

### 1.3 이성질체와 대안
같은 분자식(원자 종류와 개수가 같음)인데 구조가 다른 것들이다. 이 실험에서 규칙으로 만든 대안은 네 종류다.
| 종류 | 뜻 | 예 |
|---|---|---|
| 위치 이성질체 | 치환기가 붙은 자리만 다름 | 4-브로모 대 3-브로모 |
| 호변이성체 | 수소 하나와 이중결합 위치가 함께 옮겨 간 형태 | 케톤 ↔ 엔올 |
| 양성자화 상태 | 수소 이온이 붙거나 떨어진 형태 (pH에 따라 바뀜) | R-NH₂ ↔ R-NH₃⁺, R-COOH ↔ R-COO⁻ |
| 거울상 | 왼손·오른손처럼 겹쳐지지 않는 거울상 | (R) ↔ (S) |

거울상은 보통의 NMR로 원리상 구별되지 않는다. 그래서 엔진이 거울상을 "가름"이라고 하면 엔진이 틀린 것이다(사전등록 S2).

### 1.4 화학적 이동 예측과 HOSE 코드
- 구조를 보고 스펙트럼을 예측하는 가장 오래된 실용 방법이 **HOSE 코드**(1978, Bremser) 방식이다.
- 원리: "주변 환경이 같은 탄소는 이동값도 비슷하다." 탄소 하나를 중심으로 1결합, 2결합, 3결합, 4결합 떨어진 원자들을 차례로 적어 환경 문자열을 만든다. 데이터베이스에서 같은 환경을 가진 탄소들의 실측값을 찾아 평균이나 중앙값을 낸다.
- 넓은 환경(4결합)이 일치하면 정확하다. 일치하는 예가 없으면 좁은 환경(3, 2, 1결합)으로 물러선다. 물러설수록 부정확해진다.
- 이 실험의 예측기는 같은 원리를 **WL 해시**(Weisfeiler–Lehman, 그래프 이론에서 쓰는 이웃 정보 반복 압축)로 구현한 최소판이다. 외부 상용 예측기의 대역이다.

### 1.5 판정 층이 하는 일 (AITIA 쪽)
| 단계 | 질문 | 이 실험의 구현 |
|---|---|---|
| 자격 | 이 예측을 판별 근거로 써도 되나 | 모든 탄소가 2결합 이상 환경으로 예측됐나 (`r_used ≥ 2`) |
| 오차 지도 | 이 예측은 보통 얼마나 틀리나 | 근거 깊이 × 탄소 종류별 평균 절대 오차 |
| 일치 통계 | 이 후보 구조는 실측과 얼마나 맞나 | `M` = 오차로 나눈 평균 차이 |
| 문턱 | 얼마나 어긋나면 "안 맞다"고 하나 | 정답 구조들의 M 중 95%가 들어가는 값 `T` |
| 쌍 판정 | 정답과 대안을 가를 수 있나 | 정답은 맞고 대안은 안 맞으면 "가름" |
| 실험 전 예상 | 측정하기 전에, 이 측정으로 가를 수 있을 것인가 | 두 후보의 **예측끼리** 차이 `D`가 T보다 큰가 |

### 1.6 사전등록
결과를 보기 전에 판정 기준을 문서로 고정하고 커밋하는 것. 결과를 보고 기준을 유리하게 고치는 일을 막는다. 고쳐야 하면 원래 줄을 지우지 않고 "변경" 절에 이유와 시점을 적는다. M0 커널의 `prereg.add`와 같은 생각이다.

---

## 2. 쓴 언어·형식·도구

| 이름 | 종류 | 이 실험에서 한 일 |
|---|---|---|
| **Bash** | 셸 언어 (명령 해석기) | 가상환경 만들기, 패키지 설치, 데이터 내려받기, 스크립트 실행, git |
| **Python 3.13** | 프로그래밍 언어 | 실험 코드 전부 (`common.py`, `build.py`, `judge.py`, `extra_figs.py`) |
| **RDKit 2026.09.3** | Python용 화학 정보학 라이브러리 (속은 C++) | 분자 파일 읽기, 원자·결합 정보, 대칭, 호변이성체 열거, SMILES 만들기 |
| **NumPy** | Python 수치 계산 라이브러리 | 평균, 백분위수 |
| **Matplotlib** | Python 그래프 라이브러리 | 막대 스펙트럼 그림 |
| `statistics` | Python 표준 라이브러리 | 중앙값 |
| `pickle` | Python 표준 라이브러리 | 학습한 예측기를 파일로 저장했다가 다시 읽기 |
| `json` | Python 표준 라이브러리, 텍스트 형식 | 결과 저장 (`results/*.json`) |
| **SDF / molfile** | 분자 파일 형식 (텍스트) | 데이터베이스 원본 형식 |
| **SMILES** | 분자를 한 줄 문자열로 적는 표기 | 결과에서 구조를 사람이 읽게 적기, 중복 대안 걸러내기 |
| **SMARTS** | 분자 부분 구조를 찾는 패턴 언어 | 카복실산 찾기 |
| **InChI / InChIKey** | 국제 표준 분자 식별자 | 같은 골격끼리 묶기 |
| **Markdown** | 문서 서식 언어 | PREREG, RESULTS, 이 문서 |
| **Git** | 버전 관리 도구 | 사전등록이 결과보다 먼저라는 기록 |

### 2.1 Python 문법 중 이 코드에 나오는 것
| 문법 | 뜻 | 예 |
|---|---|---|
| `import a`, `from a import b` | 다른 파일·라이브러리의 기능을 가져온다 | `from rdkit import Chem` |
| `def f(x):` | 함수를 정의한다. 들여쓰기가 함수 몸통이다 | `def skeleton(key):` |
| `"""..."""` | 함수나 파일 맨 위의 설명문 (docstring) | |
| `#` | 주석. 실행되지 않는다 | |
| `{}` / `{1, 2}` / `{k: v}` | 빈 사전 / 집합 / 사전(키→값) | `ALLOWED = {1, 6, ...}` |
| `[]`, `(a, b)` | 리스트(바꿀 수 있는 목록), 튜플(바꿀 수 없는 묶음) | |
| `for x in xs:` | 반복 | |
| `if ... elif ... else` | 조건 분기 | |
| `continue`, `break`, `return` | 이번 반복 건너뛰기 / 반복 끝내기 / 함수 끝내고 값 돌려주기 | |
| `yield` | 값을 하나씩 내보내는 함수(생성기). 58,000개를 한꺼번에 메모리에 올리지 않고 하나씩 처리할 수 있다 | `read_records` |
| `try: ... except X: ...` | 오류가 나면 멈추지 않고 대신 처리한다 | 분자 정리 실패 시 건너뛰기 |
| `[f(x) for x in xs if c]` | 리스트 내포. 반복과 조건을 한 줄로 | |
| `{k: v for ...}` | 사전 내포 | |
| `a if c else b` | 한 줄 조건식 | |
| `lambda x: ...` | 이름 없는 짧은 함수 | `key=lambda t: t[0]` |
| `class C:` / `self` | 자료와 함수를 묶은 틀(클래스). `self`는 그 틀로 만든 개체 자신 | `class Predictor` |
| `*res` | 튜플을 풀어서 넣기 | `(*res, cls)` |
| `d.setdefault(k, []).append(v)` | 키가 없으면 빈 리스트를 만들고, 거기에 값을 추가 | 모으기 |
| `d \| e` | 두 사전 합치기 (뒤쪽이 우선) | `judge.py` 결과 정리 |
| `assert 조건, "메시지"` | 조건이 거짓이면 즉시 멈춘다. 가정 확인용 | 탄소 수 같음 확인 |
| `if __name__ == "__main__":` | 파일을 직접 실행했을 때만 아래를 실행한다. 다른 파일이 `import`할 때는 실행하지 않는다 | |
| `sys.argv` | 명령줄에서 받은 인자 목록 | 입력·출력 경로 |
| `hash(x)` | 값을 정수 하나로 압축한다. **정수만으로 된 튜플은 실행할 때마다 같은 값**이 나온다 (문자열은 실행마다 달라진다). 그래서 해시 재료로 문자열을 쓰지 않았다 (실행 확인함) | 환경 해시 |

---

## 3. 실제로 친 명령 순서

아래는 실제 실행한 명령을 순서대로 정리한 것이다. `S`는 작업용 임시 폴더(`/tmp/claude-0/s/746935585733/scratchpad`)다.

### 3.1 환경 확인
```bash
python3 --version                       # Python 3.13.18
python3 -c "import rdkit"               # 실패: RDKit 없음
pip download rdkit --no-deps -d $S/pipt # PyPI에서 받을 수 있는지 확인 → 받아짐
curl -sI https://sourceforge.net/projects/nmrshiftdb2/files/data/   # 데이터 사이트 접속 확인
```
- `python3 -c "..."`: 따옴표 안의 Python 한 줄을 실행한다.
- `pip download`: 설치하지 않고 패키지 파일만 받는다. 네트워크로 PyPI(파이썬 패키지 저장소)에 닿는지 보려고 썼다.
- `curl -sI`: 웹 주소의 머리 정보만 조용히(`-s`) 받는다(`-I`). 접속되는지 확인용.

### 3.2 가상환경과 설치
```bash
cd $S && python3 -m venv nmrenv
nmrenv/bin/pip install -q rdkit numpy
nmrenv/bin/pip install -q matplotlib
```
- `python3 -m venv nmrenv`: 이 실험만 쓰는 독립된 Python 환경을 `nmrenv` 폴더에 만든다. 시스템 Python을 더럽히지 않는다.
- `nmrenv/bin/pip install`: 그 환경 안에만 설치한다. `-q`는 출력 줄이기.

### 3.3 데이터 받기와 확인
```bash
curl -sL -o nmrlist.html "https://sourceforge.net/projects/nmrshiftdb2/files/data/"
grep -oE 'files/data/[^"/]+/download' nmrlist.html | sort -u
curl -sL -o nmrshiftdb2withsignals.sd "https://sourceforge.net/projects/nmrshiftdb2/files/data/nmrshiftdb2withsignals.sd/download"
sha256sum nmrshiftdb2withsignals.sd
grep -c '\$\$\$\$' nmrshiftdb2withsignals.sd
grep -oE '^> *<[^>]+>' nmrshiftdb2withsignals.sd | sort | uniq -c | sort -rn
```
- `curl -L`: 주소가 다른 곳으로 넘기면 따라간다. `-o 파일`: 받은 내용을 파일로 저장.
- `grep -oE '패턴'`: 정규식(`-E`)에 맞는 부분만(`-o`) 뽑는다. 여기서는 내려받을 수 있는 파일 이름 목록을 뽑았다.
- `sort -u`: 정렬하고 중복 제거.
- `sha256sum`: 파일 내용의 지문(해시)을 낸다. 나중에 같은 파일인지 확인하는 데 쓴다. 결과 `0e86…0afe`를 사전등록에 적었다.
- `grep -c '\$\$\$\$'`: SDF에서 분자 하나가 끝날 때마다 나오는 `$$$$` 줄 수를 센다 → 58,187개.
- 마지막 줄: `> <칸 이름>` 형태의 칸 이름을 모두 뽑아 몇 번 나오는지(`uniq -c`) 많은 순으로(`sort -rn`) 보여 준다. 13C 스펙트럼 칸이 33,378개로 가장 많아서 13C를 고르게 됐다.

### 3.4 형식 확인
```bash
awk 'NR<=200' nmrshiftdb2withsignals.sd | sed -n 1,80p | cut -c1-200
grep -A1 '<Solvent>' ... | sort | uniq -c | sort -rn | head
```
- `awk 'NR<=200'`: 앞 200줄만. `sed -n 1,80p`: 1–80줄만 출력. `cut -c1-200`: 줄마다 앞 200글자만.
- `grep -A1`: 찾은 줄과 그다음 1줄. 용매 칸의 값을 보려고 썼다 → 대부분 "Unreported"라서 용매는 쓰지 않기로 했다.

### 3.5 사전등록 커밋 → 코드 작성 → 실행
```bash
git add experiments/nmr_pilot/PREREG.md && git commit -m "..." && git push
cd experiments/nmr_pilot
$S/nmrenv/bin/python build.py $S/nmrdata/nmrshiftdb2withsignals.sd $S/nmr_build.pkl
git add ... && git commit ... && git push         # 코드 + 사전등록 변경 기록 (판정 전)
$S/nmrenv/bin/python judge.py $S/nmr_build.pkl .
$S/nmrenv/bin/python extra_figs.py $S/nmr_build.pkl 20032377 10016375 20027748 10008718
git add -A && git commit ... && git push         # 결과
```
- 처음에는 `python -I build.py`로 실행했다. `-I`는 "격리 모드"로, 스크립트가 있는 폴더를 import 경로에서 뺀다. 그래서 `common.py`를 찾지 못하고 실패했다. 우리가 직접 쓴 코드라 `-I`를 빼고 실행했다. 내려받은 데이터는 코드 폴더 밖에 두었다.
- `&&`: 앞 명령이 성공했을 때만 다음 명령을 실행한다.

---

## 4. 데이터 형식 해설

### 4.1 SDF와 molfile
SDF는 molfile 여러 개를 이어 붙이고, 분자마다 속성 칸을 붙인 텍스트 파일이다. 실제 첫 분자의 앞부분:

```
  CDKD                                         ← 2행: 만든 프로그램 표시 (1행은 이름, 비어 있음)
                                               ← 3행: 설명 (비어 있음)
 18 19  0  0  0  0  0  0  0  0999 V2000        ← 원자 18개, 결합 19개, V2000 형식
   -6.4010    0.5490    0.0000 C   0 ...       ← 원자 1: x, y, z 좌표, 원소 기호
   ...
   -3.4680    2.4481    0.0000 O   0 ...       ← 원자 14: 산소
  1  2  1  0  0  0  0                          ← 결합: 원자1–원자2, 단일결합(1)
  3 13  1  1  0  0  0                          ← 원자3–원자13 단일결합, 넷째 칸 1 = 쐐기(입체)
  8  9  2  0  0  0  0                          ← 이중결합(2)
M  END                                         ← molfile 끝
> <INChI key>                                  ← 속성 칸 이름
QGMWDUUHVVLHNP-JQXSQYPDSA-N                    ← 값
> <Spectrum 13C 0>
17.6;0.0Q;10|18.3;0.0T;0|22.6;0.0Q;12|...
> <Solvent>
0:Chloroform-D1 (CDCl3)
$$$$                                           ← 분자 하나 끝
```

### 4.2 `Spectrum 13C 0` 칸
`17.6;0.0Q;10` 하나가 막대 하나다. `|`로 구분한다.
| 칸 | 뜻 |
|---|---|
| `17.6` | 화학적 이동 (ppm) |
| `0.0Q` | 세기(0.0, 미기록)와 다중도 문자. Q = CH₃(4중선), T = CH₂, D = CH, S = 수소 없는 탄소 |
| `10` | 이 막대가 배정된 원자 번호. **0부터 센다** |

원자 번호가 0부터라는 것은 직접 확인했다. 위 분자에서 산소는 0부터 셀 때 13, 16, 17번인데, 스펙트럼에는 정확히 이 세 번호만 빠져 있다.

`Spectrum 13C 0`의 `0`은 그 분자의 첫 번째 13C 스펙트럼이라는 뜻이다. 둘째 스펙트럼(`13C 1`)은 쓰지 않았다.

### 4.3 InChIKey와 골격
`QGMWDUUHVVLHNP-JQXSQYPDSA-N`
- 앞 14자 `QGMWDUUHVVLHNP`: 원자 연결(골격)의 해시
- 가운데: 입체, 동위원소 등
- 같은 화합물이 여러 레코드로 들어 있어서(다른 연구실, 다른 용매) 앞 14자로 묶었다. 같은 골격이 학습과 시험에 동시에 들어가면 예측기가 답을 외워서 맞히게 되기 때문이다(정보 누수).

### 4.4 SMILES와 SMARTS
- SMILES: `CCCCCC(=O)OC`는 탄소 다섯 개 사슬 + C(=O) + O + CH₃, 즉 헥산산 메틸이다. 소문자 `c1ccccc1`은 방향족 고리, `[O-]`는 음전하 산소, `/C=C/`는 이중결합의 trans 입체.
- SMARTS: `[CX3](=O)[OX2H1]`는 "결합 3개인 탄소가 산소와 이중결합하고, 결합 2개·수소 1개인 산소와 붙은 것", 즉 카복실산 COOH다.

---

## 5. `common.py` 해설 (공용 함수, 301줄)

### 5.1 머리 (1–13줄)
```python
"""NMR 사전 실험 공용 함수: 읽기, 원자 환경 해시, 예측기, 대안 생성. ..."""
import statistics
from rdkit import Chem, RDLogger
from rdkit.Chem.MolStandardize import rdMolStandardize

RDLogger.DisableLog("rdApp.*")

ALLOWED = {1, 6, 7, 8, 9, 16, 17, 35}
MAX_R = 4
MIN_SUPPORT = 3
```
- `statistics`: 중앙값 계산용 표준 라이브러리.
- `Chem`: RDKit의 핵심 모듈. 분자 읽기, 원자, 결합, SMILES.
- `RDLogger.DisableLog("rdApp.*")`: RDKit이 분자마다 내는 경고(예: 원자가 이상)를 끈다. 58,000개를 읽으면 경고가 수천 줄 나오기 때문이다. 실패한 분자는 코드에서 건너뛴다.
- `rdMolStandardize`: 호변이성체 열거기가 들어 있는 모듈.
- `ALLOWED`: 허용 원소의 원자 번호. H(1) C(6) N(7) O(8) F(9) S(16) Cl(17) Br(35). 사전등록 3절과 같다.
- `MAX_R = 4`: 환경을 최대 4결합까지 본다.
- `MIN_SUPPORT = 3`: 학습 데이터에 같은 환경이 3번 이상 있어야 그 환경으로 예측한다.

### 5.2 `read_records` 데이터 읽기 (17–60줄)
```python
def read_records(path):
    sup = Chem.SDMolSupplier(path, removeHs=False, sanitize=True)
    for m in sup:
        if m is None:
            continue
```
- `SDMolSupplier`: SDF 파일에서 분자를 하나씩 꺼내는 RDKit 도구.
- `removeHs=False`: 읽을 때 수소를 지우지 않는다. 지우면 원자 번호가 밀려서 스펙트럼의 원자 번호와 어긋날 수 있기 때문이다.
- `sanitize=True`: 원자가, 방향족성 등을 검사하고 정리한다. 실패하면 `None`이 나오고 건너뛴다. 이 단계와 아래의 수소 제거·원자 수 확인에서 모두 906개가 빠져 57,281개가 남았다(단계별로 몇 개씩인지는 세지 않았다).

```python
        props = m.GetPropsAsDict()
        rid = str(props.get("nmrshiftdb2 ID", "")).strip()
        key = str(props.get("INChI key", "")).strip()
        spec = props.get("Spectrum 13C 0")
```
- 속성 칸을 사전으로 받는다. ID, InChIKey, 13C 스펙트럼 문자열을 꺼낸다. 없으면 빈 값.
- `str(...)`: RDKit이 ID 같은 숫자 칸을 정수로 바꿔 줄 수 있어서 문자열로 통일했다. `.strip()`은 앞뒤 공백 제거.

```python
        mapping, k = {}, 0
        for a in m.GetAtoms():
            if a.GetAtomicNum() != 1:
                mapping[a.GetIdx()] = k
                k += 1
        try:
            mh = Chem.RemoveHs(m)
        except Exception:
            continue
        if mh.GetNumAtoms() != k:
            continue
```
- 원래 번호 → 수소를 지운 뒤 번호의 대응표를 만든다. 수소가 아닌 원자에 0, 1, 2…를 차례로 매긴다.
- `RemoveHs`: 명시된 수소 원자를 지운다(수소 수는 원자 속성으로 남는다). 남은 원자 순서는 그대로 유지된다.
- 지운 뒤 원자 수가 대응표와 다르면 무언가 이상한 것이므로 건너뛴다(안전장치).

```python
        shifts = {}
        if spec:
            acc = {}
            for part in str(spec).split("|"):
                part = part.strip()
                if not part:
                    continue
                f = part.split(";")
                if len(f) < 3:
                    continue
                try:
                    val, idx = float(f[0]), int(f[2])
                except ValueError:
                    continue
                if idx not in mapping:
                    continue
                j = mapping[idx]
                if mh.GetAtomWithIdx(j).GetAtomicNum() != 6:
                    continue
                acc.setdefault(j, []).append(val)
            shifts = {j: sum(v) / len(v) for j, v in acc.items()}
        yield rid, key, mh, shifts
```
- 스펙트럼 문자열을 `|`로 자르고, 각 조각을 `;`로 잘라 [이동, 세기·다중도, 원자 번호]를 얻는다.
- 숫자로 못 바꾸는 조각, 수소에 배정된 조각, 탄소가 아닌 원자에 배정된 조각은 버린다.
- 같은 원자에 값이 여러 개 있으면 평균을 낸다.
- `yield`: (ID, 골격 키, 수소 지운 분자, {탄소 번호: 이동}) 하나를 내보내고 다음 분자로 간다.

### 5.3 `skeleton`, `fill_by_symmetry`, `eligible_mol` (63–101줄)
```python
def skeleton(key):
    return key[:14]
```
- InChIKey 앞 14자(골격). 4.3절 참고.

```python
def fill_by_symmetry(mol, shifts):
    ranks = list(Chem.CanonicalRankAtoms(mol, breakTies=False))
```
- `CanonicalRankAtoms(..., breakTies=False)`: 원자마다 "대칭 등급"을 매긴다. 대칭으로 같은 원자는 같은 등급을 받는다. `breakTies=False`가 그 동점을 깨지 말라는 뜻이다.

```python
    by_rank = {}
    for j, v in shifts.items():
        by_rank.setdefault(ranks[j], []).append(v)
    out = {}
    for a in mol.GetAtoms():
        if a.GetAtomicNum() != 6:
            continue
        i = a.GetIdx()
        if i in shifts:
            out[i] = shifts[i]
        elif ranks[i] in by_rank:
            vs = by_rank[ranks[i]]
            out[i] = sum(vs) / len(vs)
        else:
            return None
    return out
```
- 배정된 값을 대칭 등급별로 모은다.
- 모든 탄소를 돌면서, 자기 값이 있으면 쓰고, 없으면 같은 등급 탄소의 값을 복사한다. 그것도 없으면 `None`(이 분자는 시험 대상 불가).
- 왜 필요했나: nmrshiftdb2는 대칭 탄소를 하나만 적는 경우가 많다. 이 해석은 시험 판정 전에 사전등록 "변경" 절에 적었다.

```python
def eligible_mol(mol):
    n = mol.GetNumAtoms()
    if n < 6 or n > 25:
        return False
    for a in mol.GetAtoms():
        if a.GetAtomicNum() not in ALLOWED or a.GetFormalCharge() != 0:
            return False
    return True
```
- 시험 대상 조건: 무거운 원자 6–25개, 허용 원소만, 전하 없음. 사전등록 3절 그대로.

### 5.4 `env_ids` 원자 환경 해시 (105–117줄)
```python
def env_ids(mol):
    base = []
    for a in mol.GetAtoms():
        base.append(hash((a.GetAtomicNum(), int(a.GetIsAromatic()), a.GetTotalNumHs(),
                          a.GetFormalCharge(), a.GetDegree(), int(a.IsInRing()))))
    ids = [base]
```
- 반경 0의 환경 = 원자 자신의 성질 6개: 원자 번호, 방향족 여부(0/1), 붙은 수소 수, 전하, 붙은 무거운 원자 수(차수), 고리 안에 있는지(0/1).
- 이 6개 정수의 튜플을 `hash`로 정수 하나로 압축한다.

```python
    nbrs = [[(int(b.GetBondTypeAsDouble() * 2), b.GetOtherAtomIdx(a.GetIdx())) for b in a.GetBonds()]
            for a in mol.GetAtoms()]
```
- 원자마다 이웃 목록을 만든다: (결합 종류, 이웃 원자 번호).
- `GetBondTypeAsDouble()`: 단일 1.0, 방향족 1.5, 이중 2.0, 삼중 3.0. 정수로 쓰려고 2를 곱했다 → 2, 3, 4, 6.

```python
    for _ in range(MAX_R):
        prev = ids[-1]
        ids.append([hash((prev[i], tuple(sorted((bt, prev[j]) for bt, j in nbrs[i]))))
                    for i in range(len(prev))])
    return ids
```
- WL 반복을 4번 한다. 반경 r+1의 환경 = (내 반경 r 환경, 이웃들의 (결합 종류, 반경 r 환경)을 정렬한 목록)의 해시.
- 정렬하는 이유: 이웃을 어떤 순서로 적든 같은 결과가 나와야 하기 때문이다.
- 결과 `ids[r][원자]`: 그 원자의 반경 r 환경을 나타내는 정수. 두 원자의 `ids[3]`이 같으면 3결합 안쪽 환경이 (해시 충돌이 없는 한) 같다.
- 입체 정보(쐐기)는 넣지 않았다. 그래서 거울상은 예측값이 정답과 똑같다.

### 5.5 `carbon_class` 탄소 종류 (120–131줄)
```python
def carbon_class(atom):
    if atom.GetIsAromatic():
        return "aromatic"
    h = atom.GetHybridization()
    if h == Chem.HybridizationType.SP3: return "sp3"
    if h == Chem.HybridizationType.SP2: return "sp2"
    if h == Chem.HybridizationType.SP:  return "sp"
    return "sp3"
```
- 오차 지도의 칸을 나누는 데 쓴다. 방향족이 먼저이고, 그 밖은 혼성(sp3 단일결합 탄소, sp2 이중결합 탄소, sp 삼중결합 탄소)으로 나눈다. 판별이 안 되는 드문 경우는 sp3로 둔다.

### 5.6 `Predictor` 예측기 (135–170줄)
```python
class Predictor:
    def __init__(self):
        self.tab = [dict() for _ in range(MAX_R + 1)]
        self._med = None
```
- `tab[r]`: 반경 r의 환경 해시 → 그 환경을 가진 탄소들의 실측 이동 리스트. 반경 0–4라 사전 5개.

```python
    def add(self, mol, shifts):
        ids = env_ids(mol)
        for j, v in shifts.items():
            for r in range(MAX_R + 1):
                self.tab[r].setdefault(ids[r][j], []).append(v)
```
- 학습: 배정된 탄소마다 반경 0–4의 환경 각각에 실측값을 추가한다.

```python
    def freeze(self):
        self._med = [{k: (statistics.median(v), len(v)) for k, v in t.items() if len(v) >= MIN_SUPPORT}
                     for t in self.tab]
        self.tab = None
```
- 학습을 마치면 환경마다 (중앙값, 개수)로 줄인다. 3번 미만 나온 환경은 버린다.
- 평균 대신 중앙값을 쓴 이유: 잘못 배정된 값 같은 튀는 값에 덜 흔들린다.
- `self.tab = None`: 원래 리스트는 버려 메모리와 저장 파일 크기를 줄인다.

```python
    def predict(self, mol):
        ids = env_ids(mol)
        out = {}
        for a in mol.GetAtoms():
            if a.GetAtomicNum() != 6:
                continue
            i = a.GetIdx()
            res = None
            for r in range(MAX_R, -1, -1):
                hit = self._med[r].get(ids[r][i])
                if hit:
                    res = (hit[0], r, hit[1])
                    break
            if res is None:
                res = (float("nan"), -1, 0)
            out[i] = (*res, carbon_class(a))
        return out
```
- 탄소마다 반경 4부터 0까지 내려가며 학습 표에서 환경을 찾는다. 처음 찾은 반경에서 멈춘다.
- 결과: {탄소 번호: (예측값, 쓴 반경 `r_used`, 근거 수, 탄소 종류)}.
- 아무 반경에서도 못 찾으면 예측값은 `nan`(숫자 아님), 반경은 -1. 자격 심사에서 걸러진다.

### 5.7 대안 생성 (173–289줄)

**공용 도우미**
```python
def canon(mol, iso=False):
    return Chem.MolToSmiles(mol, isomericSmiles=iso)
```
- 분자를 표준 SMILES로 바꾼다. 같은 분자는 항상 같은 문자열이 나와서 중복 비교에 쓴다. `iso=False`면 입체 정보를 빼고 연결만 본다.

```python
def _fix_and_sanitize(rw, touched):
    for i in touched:
        a = rw.GetAtomWithIdx(i)
        a.SetNoImplicit(False)
        a.SetNumExplicitHs(0)
    m = rw.GetMol()
    try:
        Chem.SanitizeMol(m)
    except Exception:
        return None
    return m
```
- 결합을 옮긴 원자는 수소 수가 바뀌어야 한다. "명시 수소 0, 나머지는 원자가로 자동 계산"으로 설정하고 분자를 다시 검사한다. 화학적으로 불가능하면 `None`.

**위치 이성질체 (사전등록 6절)**
```python
def positional_isomers(mol, limit=3):
    x = canon(mol)
    dist = Chem.GetDistanceMatrix(mol)
    seen, out = {x}, []
    for t in mol.GetAtoms():
        if t.GetDegree() != 1:
            continue
        b = t.GetBonds()[0]
        if b.GetBondType() != Chem.BondType.SINGLE:
            continue
        c = b.GetOtherAtom(t)
        if c.GetAtomicNum() != 6:
            continue
```
- `GetDistanceMatrix`: 모든 원자 쌍 사이의 최단 결합 수 표.
- 말단 원자 `t`(무거운 원자 이웃이 하나뿐: CH₃, OH, Cl, Br 등)가 단일결합으로 탄소 `c`에 붙어 있으면 옮길 후보다.

```python
        for c2 in mol.GetAtoms():
            if c2.GetIdx() in (c.GetIdx(), t.GetIdx()) or c2.GetAtomicNum() != 6:
                continue
            if dist[c.GetIdx()][c2.GetIdx()] not in (1, 2) or c2.GetTotalNumHs() < 1:
                continue
            rw = Chem.RWMol(mol)
            rw.RemoveBond(c.GetIdx(), t.GetIdx())
            rw.AddBond(c2.GetIdx(), t.GetIdx(), Chem.BondType.SINGLE)
            m = _fix_and_sanitize(rw, [c.GetIdx(), c2.GetIdx()])
            if m is None:
                continue
            s = canon(m)
            if s in seen:
                continue
            seen.add(s)
            out.append(("위치 이성질체", m))
            if len(out) >= limit:
                return out
    return out
```
- 옮겨 갈 자리 `c2`: 원래 자리에서 1–2결합 떨어진, 수소가 하나 이상 있는 다른 탄소.
- `RWMol`: 고칠 수 있는 분자 사본. 결합을 끊고(`RemoveBond`) 새로 잇는다(`AddBond`).
- 이미 본 구조(원래 구조 포함)는 버린다. 대칭 때문에 다른 자리로 옮겨도 같은 분자가 되는 경우가 많다.
- 최대 3개. 원자 번호 순으로 돌기 때문에 결과는 매번 같다.

**호변이성체**
```python
def tautomers(mol, limit=3):
    x = canon(mol)
    try:
        en = rdMolStandardize.TautomerEnumerator()
        ts = list(en.Enumerate(mol))
    except Exception:
        return []
    uniq = {}
    for t in ts:
        s = canon(t)
        if s != x and s not in uniq:
            uniq[s] = t
    return [("호변이성체", uniq[s]) for s in sorted(uniq)[:limit]]
```
- RDKit의 호변이성체 열거기로 가능한 형태를 모두 만든다. 원래 구조와 중복을 빼고, SMILES 알파벳 순으로 앞 3개를 쓴다(매번 같은 결과).

**양성자화 상태**
```python
_ACID = Chem.MolFromSmarts("[CX3](=O)[OX2H1]")

def protonation_states(mol, limit=2):
    out = []
    for a in mol.GetAtoms():
        if a.GetAtomicNum() != 7 or a.GetIsAromatic() or a.GetFormalCharge() != 0:
            continue
        if a.GetHybridization() != Chem.HybridizationType.SP3:
            continue
        ok = all(n.GetAtomicNum() == 6 and n.GetHybridization() == Chem.HybridizationType.SP3
                 and not n.GetIsAromatic() for n in a.GetNeighbors())
        if not ok:
            continue
```
- 염기성 아민 찾기: 방향족이 아니고 전하가 없는 sp3 질소, 이웃이 모두 sp3 탄소인 것(아미드, 아닐린 같은 약염기는 제외).

```python
        rw = Chem.RWMol(mol)
        at = rw.GetAtomWithIdx(a.GetIdx())
        at.SetFormalCharge(1)
        at.SetNumExplicitHs(a.GetTotalNumHs() + 1)
        at.SetNoImplicit(True)
        m = rw.GetMol()
        try:
            Chem.SanitizeMol(m)
        except Exception:
            continue
        out.append(("양성자화 상태", m))
        break
```
- 질소에 +1 전하와 수소 하나를 더한다(R-NH₂ → R-NH₃⁺). 첫 번째 아민 하나만.

```python
    hits = mol.GetSubstructMatches(_ACID)
    if hits:
        o = hits[0][2]
        rw = Chem.RWMol(mol)
        at = rw.GetAtomWithIdx(o)
        at.SetFormalCharge(-1)
        at.SetNumExplicitHs(0)
        at.SetNoImplicit(True)
        m = rw.GetMol()
        try:
            Chem.SanitizeMol(m)
            out.append(("양성자화 상태", m))
        except Exception:
            pass
    return out[:limit]
```
- 카복실산을 SMARTS로 찾는다. 패턴의 셋째 원자(`hits[0][2]`)가 OH의 산소다. 수소를 떼고 -1 전하를 준다(COOH → COO⁻).

**거울상**
```python
def enantiomer(mol):
    centers = Chem.FindMolChiralCenters(mol, includeUnassigned=False, useLegacyImplementation=False)
    if not centers:
        return []
    rw = Chem.RWMol(mol)
    for a in rw.GetAtoms():
        t = a.GetChiralTag()
        if t == Chem.ChiralType.CHI_TETRAHEDRAL_CW:
            a.SetChiralTag(Chem.ChiralType.CHI_TETRAHEDRAL_CCW)
        elif t == Chem.ChiralType.CHI_TETRAHEDRAL_CCW:
            a.SetChiralTag(Chem.ChiralType.CHI_TETRAHEDRAL_CW)
    m = rw.GetMol()
    if canon(m, iso=True) == canon(mol, iso=True):
        return []
    return [("거울상", m)]
```
- 입체가 정해진 키랄 중심이 있으면 모든 중심의 방향(시계 CW ↔ 반시계 CCW)을 뒤집는다.
- 뒤집어도 같은 분자(meso 화합물)면 거울상이 따로 없으므로 버린다.

**모아서 내기**
```python
def alternatives(mol):
    return positional_isomers(mol) + tautomers(mol) + protonation_states(mol) + enantiomer(mol)

CONTROLS = {
    "위치 이성질체": "HMBC·HSQC (탄소-수소 연결로 치환 위치 확인)",
    "호변이성체": "용매·온도 변경, 1H·15N NMR",
    "양성자화 상태": "pH(pD) 적정",
    "거울상": "키랄 분석 (키랄 이동 시약, 키랄 HPLC)",
}
```
- 네 규칙의 결과를 이어 붙인다. 화합물 하나에 대안은 최대 3 + 3 + 2 + 1 = 9개다.
- `CONTROLS`: "가를 수 없음"일 때 제안할 대조군. 사전등록 6절의 표 그대로.

---

## 6. `build.py` 해설 (준비 단계, 111줄)

### 6.1 머리
```python
import pickle, random, sys, json
import numpy as np
from common import (read_records, skeleton, fill_by_symmetry, eligible_mol, alternatives, Predictor)

SEED = 20261220
N_CAL, N_MAIN, N_EXT = 1000, 20, 300
```
- `random`: 무작위 섞기. `SEED`를 고정해서 누가 돌려도 같은 화합물이 뽑힌다.
- 묶음 크기: 보정 1,000, 주 시험 20, 확장 시험 300 (사전등록 3절).

### 6.2 `stat_M` 일치 통계
```python
def stat_M(obs, pred, smap):
    o = sorted(obs)
    p = sorted(pred, key=lambda t: t[0])
    return float(np.mean([abs(oi - pi[0]) / smap(pi) for oi, pi in zip(o, p)]))
```
- 실측 이동들과 예측 이동들을 각각 작은 값부터 정렬해 순서대로 짝짓는다.
- 왜 정렬인가: 대안 구조는 원자 배정을 모른다. 1차원 값 두 묶음을 짝지을 때 차이 합을 가장 작게 만드는 짝짓기가 "둘 다 정렬해서 순서대로"다. 대안에 가장 유리하게 짝지어 주는 셈이라 보수적이다.
- 짝마다 |실측 − 예측|을 그 예측 탄소의 오차 `s`로 나눈다. 정확한 예측에서 1 ppm 어긋나는 것과, 원래 부정확한 예측에서 1 ppm 어긋나는 것을 다르게 세기 위해서다.
- 그 평균이 `M`이다. 작을수록 잘 맞는다.
- 같은 분자식이라 탄소 수가 같으므로 `zip`이 남김없이 짝짓는다.

### 6.3 `make_smap` 오차 찾기 함수
```python
def make_smap(errmap):
    def smap(p):
        _, r, _, cls = p
        return errmap.get((r, cls), errmap[(r, "*")])
    return smap
```
- 예측 하나(값, 반경, 근거 수, 종류)를 받아 오차 지도에서 `s`를 찾는 함수를 만들어 돌려준다.
- (반경, 종류) 칸이 없으면(잔차 30개 미만) 같은 반경 전체값 `(r, "*")`을 쓴다.

### 6.4 `main` 1단계: 읽고 묶고 섞기
```python
    recs = list(read_records(path))
    by_skel = {}
    for i, (rid, key, mol, sh) in enumerate(recs):
        by_skel.setdefault(skeleton(key), []).append(i)
    skels = sorted(by_skel)
    random.Random(SEED).shuffle(skels)
```
- 모든 레코드를 읽어 리스트로 만든다(57,281개).
- 골격 → 레코드 번호 목록으로 묶는다.
- 골격 목록을 먼저 정렬해서 시작 순서를 고정한 뒤, 고정 씨앗으로 섞는다.

### 6.5 2단계: 시험 대상 고르기
```python
    need = N_CAL + N_MAIN + N_EXT
    chosen = []
    for sk in skels:
        if len(chosen) >= need:
            break
        for i in by_skel[sk]:
            rid, key, mol, sh = recs[i]
            if not sh or not eligible_mol(mol):
                continue
            filled = fill_by_symmetry(mol, sh)
            if filled is None:
                continue
            if not alternatives(mol):
                continue
            chosen.append((sk, i, filled))
            break
    cal, main_t, ext = chosen[:N_CAL], chosen[N_CAL:N_CAL + N_MAIN], chosen[N_CAL + N_MAIN:need]
    held = {c[0] for c in chosen}
```
- 섞인 골격을 차례로 보면서, 그 골격의 레코드 중 조건을 모두 만족하는 첫 레코드 하나를 고른다. 조건은 13C 배정이 있음, 크기·원소·전하 조건, 대칭으로 채워 모든 탄소에 값이 있음, 대안이 하나 이상 생김이다.
- 1,320개가 모이면 멈춘다. 앞 1,000개는 보정, 다음 20개는 주 시험, 다음 300개는 확장 시험이다. 순서로 자르므로 서로 겹치지 않는다.
- `held`: 뽑힌 골격들. 학습에서 뺀다.

### 6.6 3단계: 예측기 학습
```python
    pred = Predictor()
    ntrain = 0
    for rid, key, mol, sh in recs:
        if sh and skeleton(key) not in held:
            pred.add(mol, sh)
            ntrain += 1
    pred.freeze()
```
- 13C 배정이 있고 뽑힌 골격이 아닌 모든 레코드로 학습한다(31,967개). 시험 조건(크기, 원소)을 만족하지 않는 큰 분자도 학습에는 쓴다.

### 6.7 4단계: 오차 지도
```python
    res = {}
    for sk, i, filled in cal:
        mol = recs[i][2]
        p = pred.predict(mol)
        for j, v in filled.items():
            val, r, n, cls = p[j]
            if r >= 2:
                res.setdefault((r, cls), []).append(abs(v - val))
                res.setdefault((r, "*"), []).append(abs(v - val))
    errmap = {}
    for r in (2, 3, 4):
        errmap[(r, "*")] = float(np.mean(res.get((r, "*"), [np.nan])))
    for k, v in res.items():
        if k[1] != "*" and len(v) >= 30:
            errmap[k] = float(np.mean(v))
    smap = make_smap(errmap)
```
- 보정 묶음의 정답 구조를 예측해서, **배정이 알려진 그대로** 탄소마다 |실측 − 예측|을 모은다(여기서는 정렬하지 않는다. 정답 배정을 아니까).
- 반경 2 이상으로 예측된 탄소만 쓴다(자격 문턱과 같은 기준).
- (반경, 종류) 칸과 (반경, 전체) 칸에 동시에 넣는다. 평균을 내서 `errmap`을 만든다. 잔차 30개 미만 칸은 만들지 않는다 → 나중에 전체값으로 대신한다.

### 6.8 5단계: 문턱 T
```python
    Ms, n_inelig = [], 0
    for sk, i, filled in cal:
        mol = recs[i][2]
        p = pred.predict(mol)
        if any(t[1] < 2 for t in p.values()):
            n_inelig += 1
            continue
        Ms.append(stat_M(list(filled.values()), list(p.values()), smap))
    T = float(np.percentile(Ms, 95))
```
- 보정 정답 구조마다 자격을 먼저 본다. 탄소 하나라도 반경 2 미만이면 보류로 센다(770개).
- 자격을 통과한 230개는 정렬 짝짓기로 `M`을 계산한다. 시험 때와 같은 방법이다.
- `T`: 그 230개 `M`의 95번째 백분위수 = 1.773. "정답 구조라도 이만큼은 어긋날 수 있다"의 경계다.
- 오차 지도와 T를 같은 보정 묶음으로 만들었다. 시험 묶음은 이 단계에서 전혀 쓰지 않았다.

### 6.9 6단계: 요약 출력과 저장
```python
    errtab = {f"r{k[0]}/{k[1]}": {"MAE": round(v, 3), "n": len(res.get(k, []))} for k, v in sorted(errmap.items(), key=str)}
    summary = {...}
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    keep = lambda lst: [(sk, recs[i][0], recs[i][2], f) for sk, i, f in lst]
    with open(out, "wb") as fh:
        pickle.dump({"pred": pred, "errmap": errmap, "T": T, "summary": summary,
                     "main": keep(main_t), "ext": keep(ext)}, fh)
```
- 오차 지도를 읽기 좋은 표로 바꾸고 요약과 함께 화면에 찍는다. `ensure_ascii=False`는 한글을 그대로 출력하라는 뜻이다.
- 예측기, 오차 지도, T, 시험 묶음(골격, ID, 분자, 실측값)을 pickle 파일 하나로 저장한다. judge.py가 이 파일을 읽는다. pickle은 크고 다시 만들 수 있어서 저장소에 넣지 않았다(`.gitignore`).

---

## 7. `judge.py` 해설 (판정 단계, 133줄)

### 7.1 머리
```python
import json, os, pickle, sys
import numpy as np
from rdkit import Chem
from build import stat_M, make_smap
from common import alternatives, CONTROLS, canon
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

KIND_EN = {"위치 이성질체": "positional", ...}
```
- 일치 통계와 오차 찾기는 `build.py`의 것을 그대로 가져와 쓴다. 보정 때와 시험 때 계산이 똑같다는 보장이다.
- `matplotlib.use("Agg")`: 화면 없이 그림 파일만 만드는 방식. 서버 환경이라 화면이 없다.
- 그림 글자는 영어로 했다. 이 환경에 한글 글꼴이 없어서 한글이 네모로 깨지기 때문이다.

### 7.2 `judge_one` 화합물 하나 판정
```python
def judge_one(rid, mol, filled, pred, smap, T):
    obs = list(filled.values())
    pX = pred.predict(mol)
    x_ok = all(t[1] >= 2 for t in pX.values())
    MX = stat_M(obs, list(pX.values()), smap) if x_ok else None
```
- 정답 구조 X를 예측하고 자격을 본다. 자격이 있으면 `M(X)`를 계산하고, 없으면 `None`.

```python
    pairs = []
    for kind, A in alternatives(mol):
        pA = pred.predict(A)
        assert len(pA) == len(pX), "탄소 수가 다름"
        a_ok = all(t[1] >= 2 for t in pA.values())
        MA = stat_M(obs, list(pA.values()), smap) if a_ok else None
```
- 대안마다 예측하고 자격을 보고 `M(A)`를 계산한다.
- `assert`: 대안의 탄소 수가 다르면 대안 생성이 잘못된 것이므로 즉시 멈춘다. 실행 중 한 번도 멈추지 않았다.

```python
        D = None
        if x_ok and a_ok:
            px = sorted(v[0] for v in pX.values())
            pa = sorted(pA.values(), key=lambda t: t[0])
            D = float(np.mean([abs(a - b[0]) / smap(b) for a, b in zip(px, pa)]))
```
- 실험 전 예상: 실측을 쓰지 않고 **X의 예측과 A의 예측끼리** 같은 방식으로 비교한다. 측정하기 전에 "이 측정으로 둘을 가를 수 있을까"를 묻는 계산이다(원문 5-2).

```python
        if not (x_ok and a_ok):
            why = []
            if not x_ok:
                why.append("참 구조 예측이 적용 범위 밖")
            if not a_ok:
                low = sum(1 for t in pA.values() if t[1] < 2)
                why.append(f"대안 탄소 {low}개가 적용 범위 밖")
            verdict = "보류"
        elif MX > T:
            verdict, why = "판정 불가", ["참 구조도 실측과 맞지 않음"]
        elif MA > T:
            verdict, why = "가름", []
        else:
            verdict, why = "가를 수 없음", [CONTROLS[kind]]
```
- 사전등록 5절의 판정 규칙을 순서대로 그대로 옮긴 부분이다.
  1. 둘 중 하나라도 자격이 없으면 보류. 이유를 함께 남긴다.
  2. 정답도 안 맞으면 판정 불가.
  3. 정답은 맞고 대안은 안 맞으면 가름.
  4. 둘 다 맞으면 가를 수 없음. 이유 칸에 대조군 제안을 넣는다.

```python
        pairs.append({"kind": kind, "smiles": canon(A, iso=True), "eligible": a_ok, "M": MA, "D": D,
                      "expect_separable": (D > T) if D is not None else None,
                      "verdict": verdict, "why": why, "_pred": sorted(v[0] for v in pA.values())})
    return {"id": rid, "smiles": canon(mol, iso=True), "n_C": len(pX), "eligible": x_ok, "M": MX,
            "x_consistent": (MX <= T) if MX is not None else None, "pairs": pairs,
            "_obs": sorted(obs), "_predX": sorted(v[0] for v in pX.values())}
```
- 결과를 사전으로 정리한다. 밑줄(`_`)로 시작하는 칸은 그림용 원자료라 JSON에는 쓰지 않는다.

### 7.3 `plot` 막대 스펙트럼 그림
```python
def plot(res, T, path):
    rows = [("observed", res["_obs"], None), ("X predicted", res["_predX"], res["M"])]
    for p in res["pairs"]:
        rows.append((f"{KIND_EN[p['kind']]}: {p['verdict_en']}", p["_pred"], p["M"]))
    fig, axes = plt.subplots(len(rows), 1, figsize=(8, 0.9 * len(rows) + 0.6), sharex=True)
    for ax, (label, shifts, M) in zip(axes, rows):
        ax.vlines(shifts, 0, 1, color="black" if label == "observed" else "tab:blue", lw=1.2)
        tag = label + (f"  (M={M:.2f})" if M is not None else ("" if label == "observed" else "  (no eligible prediction)"))
        ax.set_yticks([])
        ax.text(0.01, 0.75, tag, transform=ax.transAxes, fontsize=8)
        ax.set_ylim(0, 1.3)
    axes[-1].set_xlim(230, -5)
    axes[-1].set_xlabel("13C chemical shift (ppm)")
    fig.suptitle(f"nmrshiftdb2 {res['id']}  threshold T={T:.2f}", fontsize=9)
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)
```
- 줄 하나에 스펙트럼 하나: 맨 위가 실측(검정), 그 아래가 정답 예측, 그 아래가 대안별 예측(파랑).
- `subplots(..., sharex=True)`: 여러 줄이 같은 가로축을 공유한다. 세로로 맞대어 비교하기 좋다.
- `vlines`: 이동값마다 세로 막대를 그린다(높이는 모두 1, 세기 정보는 쓰지 않음).
- 줄마다 왼쪽 위에 이름, 판정, `M` 값을 적는다. 자격이 없어 예측을 못 쓰면 "no eligible prediction". 자격이 없어도 예측값 자체는 있으므로 막대는 그려진다.
- `set_xlim(230, -5)`: NMR 관례대로 큰 값이 왼쪽이다.
- 대칭 탄소는 같은 위치에 막대가 겹쳐 그려진다. 그래서 그림에서 막대 개수가 곧 피크 개수다. 이 덕분에 para/meta 문제를 눈으로 찾았다.

### 7.4 `summarize` 기준별 집계
```python
def summarize(results, T):
    xs = [r for r in results if r["eligible"]]
    s1 = sum(1 for r in xs if r["x_consistent"])
```
- S1: 자격 통과 정답 중 `M ≤ T`인 수.

```python
    pairs = [p for r in results for p in r["pairs"]]
    ens = [p for p in pairs if p["kind"] == "거울상"]
    en_decided = [p for p in ens if p["verdict"] in ("가름", "가를 수 없음")]
```
- S2: 거울상 쌍 중 판정이 난(보류·판정 불가가 아닌) 것. 이번에는 0개였다.

```python
    elig_pairs = [(r, p) for r in results for p in r["pairs"] if r["eligible"] and p["eligible"]]
    danger = [(r, p) for r, p in elig_pairs if p["M"] <= T and r["M"] > T]
```
- S3: 둘 다 자격 있는 쌍 중 "대안은 맞고 정답은 안 맞는" 위험한 경우.

```python
    by_kind = {}
    for p in pairs:
        d = by_kind.setdefault(p["kind"], {"가름": 0, "가를 수 없음": 0, "보류": 0, "판정 불가": 0})
        d[p["verdict"]] += 1
    agree = [(p["expect_separable"], p["verdict"]) for r, p in elig_pairs if r["x_consistent"]]
    agree_n = sum(1 for e, v in agree if (e and v == "가름") or ((not e) and v == "가를 수 없음"))
```
- 대안 종류 × 판정 표를 만든다.
- 실험 전 예상 일치: 정답이 맞는 쌍만 보고, "가를 수 있을 것"이면서 "가름"이거나, "못 가를 것"이면서 "가를 수 없음"이면 일치로 센다.

### 7.5 `main`
```python
def main(pkl, outdir):
    d = pickle.load(open(pkl, "rb"))
    pred, T = d["pred"], d["T"]
    smap = make_smap(d["errmap"])
    os.makedirs(os.path.join(outdir, "figures"), exist_ok=True)
    os.makedirs(os.path.join(outdir, "results"), exist_ok=True)
    allres = {}
    for name in ("main", "ext"):
        res = [judge_one(rid, mol, f, pred, smap, T) for sk, rid, mol, f in d[name]]
        for r in res:
            for p in r["pairs"]:
                p["verdict_en"] = VERDICT_EN[p["verdict"]]
        if name == "main":
            for r in res:
                plot(r, T, os.path.join(outdir, "figures", f"main_{r['id']}.png"))
        allres[name] = res
        clean = [...]   # 밑줄 칸을 뺀 사본
        json.dump(clean, open(os.path.join(outdir, "results", f"{name}.json"), "w"), ensure_ascii=False, indent=1)
    summ = {"T": T, "main": summarize(allres["main"], T), "ext": summarize(allres["ext"], T),
            "all": summarize(allres["main"] + allres["ext"], T), "build": d["summary"]}
    json.dump(summ, open(os.path.join(outdir, "results", "summary.json"), "w"), ensure_ascii=False, indent=1)
    print(json.dumps(...))
```
- 저장해 둔 준비 결과를 읽는다. 판정 단계는 예측기를 다시 학습하지 않는다.
- 주 시험과 확장 시험을 각각 판정한다. 주 시험 20개는 모두 그림을 그린다.
- 화합물별 결과(`main.json`, `ext.json`)와 요약(`summary.json`)을 쓴다. RESULTS.md의 숫자는 전부 `summary.json`에서 옮겼다.

---

## 8. `extra_figs.py` 해설 (14줄)

```python
import pickle, sys, os
from build import make_smap
from judge import judge_one, plot, VERDICT_EN
d = pickle.load(open(sys.argv[1], "rb"))
smap = make_smap(d["errmap"])
want = set(sys.argv[2:])
for sk, rid, mol, f in d["ext"]:
    if rid in want:
        r = judge_one(rid, mol, f, d["pred"], smap, d["T"])
        for p in r["pairs"]:
            p["verdict_en"] = VERDICT_EN[p["verdict"]]
        plot(r, d["T"], os.path.join("figures", f"ext_{rid}.png"))
```
- 확장 시험에서 명령줄로 받은 ID들만 골라 같은 `judge_one`과 `plot`으로 그림을 그린다.
- 판정 결과를 바꾸지 않는다. 결과를 본 뒤 설명용으로 고른 그림이라는 점을 RESULTS.md에 밝혔다.

---

## 9. 숫자가 어디서 나왔나

| RESULTS.md의 숫자 | 나온 곳 |
|---|---|
| 레코드 57,281, 학습 31,967 | `build.py` 출력, `summary.json`의 `build` |
| 보정 자격 230 / 보류 770, T = 1.773 | `build.py` 5단계 |
| 오차 지도 표 | `build.py` 4단계, `summary.json`의 `build.errmap` |
| 자격 통과 정답 66, 일치 60 | `judge.py` `summarize` → `summary.json`의 `all` |
| 위험한 오판 0/49 | 같은 곳 `danger`, `eligible_pairs` |
| 종류별 판정표 | 같은 곳 `by_kind` |
| 실험 전 예상 일치 44/47 | 같은 곳 `expect_agree`, `expect_total` |
| 화합물별 사례(SMILES, M, D) | `results/ext.json`, `results/main.json` |

---

## 10. 내가 내린 설계 판단과 이유

| 판단 | 이유 | 다른 선택지 |
|---|---|---|
| 13C만 씀 | 데이터에서 가장 많고(33,378), 탄소마다 막대 하나라 구조가 단순하다 | 1H는 결합 갈라짐이 있어 다루기 복잡하다 |
| 예측기를 직접 만듦 | 이 환경에서 바로 쓸 수 있는 외부 예측기를 확인하지 못했다. 실험의 목적은 예측기 성능이 아니라 판정 층 확인이다 | nmrshiftdb2 공식 예측기(`predictorc.jar`, Java), 상용 도구, 양자계산 |
| 골격 단위로 나눔 | 같은 화합물이 학습과 시험에 함께 들어가는 정보 누수를 막는다 | 레코드 단위로 나누면 성능이 부풀려진다 |
| 자격 문턱 `r ≥ 2` | 오차 지도에서 반경 1 이하는 오차가 너무 클 것으로 보고 미리 정했다 | 문턱을 낮추면 보류가 줄지만 오판이 늘 수 있다. 결과를 본 뒤에는 바꾸지 않았다 |
| 정렬 짝짓기 | 대안은 원자 배정을 모른다. 정렬은 대안에 가장 유리한 짝짓기라 보수적이다 | 피크 수 비교를 더해야 한다 (11절) |
| 오차로 나눈 평균 `M` | 정확한 탄소와 부정확한 탄소의 어긋남을 같은 눈금에 놓는다 | 최댓값 기준은 탄소 수가 많을수록 정답도 떨어진다 |
| 95번째 백분위수 문턱 | "정답도 5%는 이 정도 어긋난다"는 경계. 위험한 오판을 줄이는 쪽으로 보수적이다 | 99%면 가름이 줄고, 90%면 정답도 더 많이 떨어진다 |
| 용매 무시 | 대부분 "Unreported"라서 쓸 수 없다 | 용매가 기록된 레코드만 따로 보는 실험 |

---

## 11. 알려진 약점과 버그 가능성

1. **피크 수를 버린다.** `stat_M`이 대칭으로 겹친 탄소를 따로따로 짝짓는다. para/meta처럼 피크 개수가 다른 경우를 놓친다(RESULTS 4절). 고치려면 "대칭으로 정해지는 서로 다른 피크 수"를 비교하는 규칙을 더하고, para/meta 거부 사례를 함께 넣어야 한다. 결과를 본 뒤라 이번 판정에는 반영하지 않았다.
2. **해시 충돌.** `hash`는 64비트 정수다. 서로 다른 환경이 같은 값을 받을 확률은 이 규모(수십만 환경)에서 매우 작지만 0은 아니다.
3. **WL 해시와 HOSE 코드는 같지 않다.** 원리는 같지만 세부(고리 표현, 결합 순서 표기)가 다르다. 그래서 "HOSE 예측기"가 아니라 "HOSE 원리의 최소판"이라고 적었다.
4. **위치 이성질체 규칙이 좁다.** 말단 원자를 1–2결합 거리로만 옮긴다. 고리 안 원자를 바꾸는 이성질체나 사슬 길이 재배치는 만들지 않는다.
5. **양성자화 규칙이 좁다.** 첫 번째 아민과 첫 번째 카복실산만 다룬다. 페놀, 피리딘류, 아미딘 등은 없다.
6. **거울상은 이번에 시험되지 않았다.** 거울상이 생긴 37개 화합물은 정답 구조부터 자격이 없었다. 엔진이 거울상을 "가를 수 없음"으로 판정하는지는 확인하지 못했다(S2).
7. **문턱 여유가 작다.** S1이 90.9%(60/66)라서 정답 하나만 더 어긋났어도 기준 미달이었다.
8. **주 시험 20개가 사실상 비었다.** 자격 통과가 1개뿐이었다. 사전등록대로 확장 300개를 함께 봤지만, "20개 시연"이라는 처음 목적은 달성하지 못했다.
9. **대칭 채우기의 해석.** 배정이 하나만 적힌 대칭 탄소에 같은 값을 복사했다. 원자료의 배정이 틀렸다면 그 오류도 함께 복사된다.
10. **`fill_by_symmetry`는 시험 대상 고르기에만 쓰고 학습에는 쓰지 않았다.** 학습에는 배정된 원자만 들어간다. 의도한 것이지만 둘이 다르다는 점은 적어 둔다.

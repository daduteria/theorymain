import json, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.comments import Comment

src, out = sys.argv[1], sys.argv[2]
res = json.load(open(src, encoding="utf-8"))
F = Font(name="Arial", size=10); FB = Font(name="Arial", size=10, bold=True)
HEAD = PatternFill("solid", fgColor="DDE4EE")
wb = Workbook()

def header(ws, cols, widths):
    ws.append(cols)
    for i, c in enumerate(ws[1], 1):
        c.font = FB; c.fill = HEAD; c.alignment = Alignment(wrap_text=True, vertical="top")
        ws.column_dimensions[c.column_letter].width = widths[i - 1]
    ws.freeze_panes = "A2"

yn = lambda b: "Y" if b else "N"
def num(v, nd=4):
    return None if v is None else round(v, nd)

# ---- 화합물
wc = wb.active; wc.title = "화합물"
header(wc, ["레코드 ID", "참 구조 SMILES", "용매", "예측기 자격", "가장 낮은 r_used", "실측과 일치", "불일치 이유",
            "실측 피크 수", "예측 피크 수", "M", "겹침 확률 P", "겹침 수", "피크를 나눈 이유", "후보 수",
            "데이터 판정 쌍 수", "위험 쌍 수", "위험 화합물"],
       [11, 40, 18, 9, 9, 9, 34, 8, 8, 8, 10, 7, 26, 7, 9, 8, 9])
n = len(res) + 1
for k, r in enumerate(res, start=2):
    c = r["cons"] or {}
    wc.append([r["id"], r["smiles"], r["solvent"], yn(r["eligible"]), r["min_r"],
               ("Y" if c.get("consistent") else "N") if r["eligible"] else "-",
               c.get("reason", "") if r["eligible"] else "예측기 적용 범위 밖",
               c.get("n_obs"), c.get("n_pred"), num(c.get("M")), num(c.get("P"), 6), c.get("merges"),
               ", ".join(r["split_reasons"]), len(r["pairs"]),
               f"=COUNTIFS('후보쌍'!$A:$A,A{k},'후보쌍'!$N:$N,\"Y\")",
               f"=COUNTIFS('후보쌍'!$A:$A,A{k},'후보쌍'!$O:$O,\"Y\")",
               f"=IF(P{k}>0,\"Y\",\"N\")"])

# ---- 후보쌍
wp = wb.create_sheet("후보쌍")
header(wp, ["레코드 ID", "참 구조 SMILES", "대안 종류", "대안 SMILES", "방법 능력(1D 13C)", "참 구조 자격", "참 구조 일치",
            "대안 자격", "대안 일치", "판정", "이유", "대안 M", "대안 겹침 확률 P", "데이터 판정 쌍", "위험 쌍",
            "실험 전 예상: 가를 수 있음"],
       [11, 36, 12, 36, 12, 8, 8, 8, 8, 20, 40, 8, 10, 9, 8, 10])
k = 2
for r in res:
    xc = ("Y" if r["cons"]["consistent"] else "N") if r["eligible"] else "-"
    for p in r["pairs"]:
        c = p.get("cons") or {}
        ae = "-" if p["eligible"] is None else yn(p["eligible"])
        ac = ("Y" if c.get("consistent") else "N") if c else "-"
        wp.append([r["id"], r["smiles"], p["kind"], p["smiles"], p.get("capability", ""), yn(r["eligible"]), xc,
                   ae, ac, p["verdict"], " / ".join(p["why"]), num(c.get("M")), num(c.get("P"), 6),
                   f"=IF(AND(C{k}<>\"거울상\",F{k}=\"Y\",H{k}=\"Y\"),\"Y\",\"N\")",
                   f"=IF(AND(N{k}=\"Y\",I{k}=\"Y\",G{k}=\"N\"),\"Y\",\"N\")",
                   "-" if p["expect"] is None else yn(p["expect"])])
        k += 1
m = k - 1

# ---- 요약 (수식)
ws = wb.create_sheet("요약", 0)
ws.column_dimensions["A"].width = 46; ws.column_dimensions["B"].width = 14; ws.column_dimensions["C"].width = 60
ws.append(["NMR 4차 사전 실험 — 주 구성 B 시험 묶음 결과 (nmrshiftdb2, 새 골격 2,000개)"]); ws["A1"].font = Font(name="Arial", size=12, bold=True)
ws.append(["값은 모두 '화합물'·'후보쌍' 시트에서 수식으로 계산한다."]);
ws.append([])
ws.append(["지표", "값", "정의 / 사전 기준"])
C, P = "'화합물'", "'후보쌍'"
rows = [
 ("시험 화합물 수", f"=COUNTA({C}!A2:A{n})", "", "0"),
 ("예측기 자격 통과 정답 구조 (n)", f"=COUNTIFS({C}!D2:D{n},\"Y\")", "모든 탄소 r_used ≥ 1", "0"),
 ("그중 실측과 일치 (k)", f"=COUNTIFS({C}!D2:D{n},\"Y\",{C}!F2:F{n},\"Y\")", "", "0"),
 ("Q1 참 구조 일치율", "=B7/B6", "기준 ≥ 90%", "0.0%"),
 ("Q1 단측 95% 하한 (Clopper–Pearson)", "=IF(B7=0,0,BETAINV(0.05,B7,B6-B7+1))", "", "0.0%"),
 ("데이터 판정 쌍이 있는 화합물", f"=COUNTIFS({C}!O2:O{n},\">0\")", "Q2 분모", "0"),
 ("위험 화합물", f"=COUNTIFS({C}!Q2:Q{n},\"Y\")", "참 구조 불일치 + 대안 일치인 쌍이 있는 화합물", "0"),
 ("Q2 화합물 단위 위험률", "=B11/B10", "", "0.0%"),
 ("Q2 단측 95% 상한 (Clopper–Pearson)", "=IF(B11=B10,1,BETAINV(0.95,B11+1,B10-B11))", "기준 ≤ 5%", "0.00%"),
 ("거울상을 뺀 후보 쌍", f"=COUNTIFS({P}!C2:C{m},\"<>거울상\")", "Q3 분모", "0"),
 ("가름", f"=COUNTIFS({P}!J2:J{m},\"가름\")", "", "0"),
 ("가를 수 없음", f"=COUNTIFS({P}!J2:J{m},\"가를 수 없음\")", "", "0"),
 ("Q3 수행률", "=(B15+B16)/B14", "기준 ≥ 10%", "0.0%"),
 ("보류", f"=COUNTIFS({P}!J2:J{m},\"보류\")", "예측기 적용 범위 밖", "0"),
 ("판정 불가", f"=COUNTIFS({P}!J2:J{m},\"판정 불가\")", "참 구조도 실측과 맞지 않음", "0"),
 ("거울상: 가를 수 없음(방법상 불가)", f"=COUNTIFS({P}!J2:J{m},\"가를 수 없음(방법상 불가)\")", "용매 기록 있음 → 비키랄 조건 확인", "0"),
 ("거울상: 보류(조건 미확인)", f"=COUNTIFS({P}!J2:J{m},\"보류(조건 미확인)\")", "용매 기록 없음", "0"),
 ("거짓 대안 배제율", "=B15/(B15+B16)", "데이터 판정 쌍 중 가름", "0.0%"),
]
for lab, f, note, fmt in rows:
    ws.append([lab, f, note]); ws.cell(ws.max_row, 2).number_format = fmt
ws["B8"].comment = Comment("사전등록(PREREG.md 4절) 기준 ≥ 90%", "AITIA")
for row in ws.iter_rows():
    for c in row:
        if c.row not in (1,) : c.font = FB if c.row == 4 else F

# ---- 읽는법
wr = wb.create_sheet("읽는법", 1)
wr.column_dimensions["A"].width = 26; wr.column_dimensions["B"].width = 100
for line in [
 ("출처", "nmrshiftdb2withsignals.sd (sha256 0e866883…a0afe), AITIA 리포 experiments/nmr_pilot4, 구성 B (예측기 P2 + 갈림 규칙 dia4 + 겹침 모델 d)"),
 ("원본 파일", "results/test_B.json (판정 프로그램 judge4.py가 생성). 이 엑셀은 그것을 표로 옮긴 것"),
 ("참 구조", "데이터베이스에 기록된 구조. 실험에서는 정답으로 안다"),
 ("대안", "참 구조에서 자동 생성한 경쟁 후보: 위치 이성질체, 호변이성체, 양성자화 상태, 거울상"),
 ("일치", "실측 ¹³C 피크 목록과 후보의 예측 피크가 맞음: 피크 수 규칙, 이동값 차이 M ≤ T(2.107), 우연 겹침 확률 P ≥ 0.01"),
 ("판정", "가름 = 참 구조 일치, 대안 불일치 / 가를 수 없음 = 둘 다 일치(대조 실험 제안) / 판정 불가 = 참 구조도 불일치 / 보류 = 예측기 적용 범위 밖 / 거울상은 데이터 없이 방법 능력으로"),
 ("위험 쌍", "참 구조 불일치 + 대안 일치. 실제 쓰임이면 참을 버리고 거짓을 남기는 오판"),
 ("r_used", "예측기가 학습 자료에서 환경이 정확히 일치한 반경(0–4). 0이면 적용 범위 밖"),
 ("M", "실측-예측 차이를 예측 오차로 나눈 평균. 작을수록 잘 맞음"),
 ("피크를 나눈 이유", "label-multi-stereo / label-double-bond = 표지 치환 시험으로 부분입체 위치, amide-rotation = 아마이드 회전 장벽"),
 ("주의", "피크 목록은 데이터베이스에 정리된 값이며 원시 스펙트럼이 아니다. 결과는 nmrshiftdb2 안의 일반화까지만 말한다"),
]:
    wr.append(list(line))
for row in wr.iter_rows():
    for c in row:
        c.font = FB if c.column == 1 else F; c.alignment = Alignment(wrap_text=True, vertical="top")
for wsx in (wc, wp):
    for row in wsx.iter_rows(min_row=2):
        for c in row: c.font = F
wb.save(out)
print(n - 1, m - 1)

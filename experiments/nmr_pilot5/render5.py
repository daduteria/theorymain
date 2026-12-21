"""profile_B.json → results/PROFILE_TABLES.md, export/profile_B.xlsx (표만 만든다, 해석은 보고서에)."""
import json, os, sys
from openpyxl import Workbook
from openpyxl.styles import Font

sys.path.insert(0, os.path.dirname(__file__))
VAR_KO = {"cls": "대표 분류", "mw": "분자량", "nC": "탄소 수", "fg": "작용기(겹침)", "stereo": "입체 중심",
          "ez": "E/Z 이중 결합", "ring": "고리", "arom": "방향족 탄소 비율", "sym": "대칭 등가 탄소 비율",
          "peakdiff": "관측−예측 피크 수(진단 전용)", "min_r": "예측기 범위 min_r", "solvent": "용매"}
COLS = ["층", "N", "자격", "평가 가능률", "일치", "조건부 일치율", "하한", "전체 일치 비중", "위험", "위험 분모",
        "위험 상한", "수행률", "시드 범위(%p)", "시드 뒤집힘", "표시"]


def pct(x, d=1):
    return "–" if x is None else f"{100 * x:.{d}f}%"


def row(lv, b):
    tag = ",".join(t for t, f in (("표본 부족", b["small"]), ("약점 후보", b["weak"]), ("시드 불안정", b["seed_unstable"])) if f)
    return [lv, b["N"], b["eligible"], b["evaluable"], b["consistent"], b["Q1"], b["Q1_lo"], b["share"], b["risk_k"],
            b["risk_den"], b["risk_hi"], b["cov"], None if b["seed_Q1_range"] is None else 100 * b["seed_Q1_range"],
            b["seed_flips"], tag]


def main(src, md, xl):
    r = json.load(open(src))
    L = ["# NMR 5차 단계 B 층별 표 (자동 생성, `render5.py`)", "", "구성 B, 4차 새 시험 묶음 2,000개. 시드 열은 예측기 시드 20261221 / 1 / 2 비교.", ""]
    wb = Workbook()
    ws0 = wb.active
    ws0.title = "전체"
    ws0.append(["시드", "일치", "자격", "하한", "위험", "위험 분모", "상한", "가름+가를 수 없음", "거울상 아닌 쌍"])
    for n, m in r["overall"].items():
        ws0.append([n, m["consistent"], m["eligible"], m["Q1_lo"], m["risk_k"], m["risk_den"], m["risk_hi"], m["sep"] + m["ns"], m["ne_pairs"]])
    ws0.append([])
    for k, v in r["seed"].items():
        ws0.append([k, v])
    for k, v in r["cluster_boot"].items():
        ws0.append([k, v["clusters"], v["lo95"], v["hi95"]])
    for v, g in r["strata"].items():
        L += [f"## {VAR_KO[v]}", "", "| " + " | ".join(COLS) + " |", "|" + "---|" * len(COLS)]
        ws = wb.create_sheet(VAR_KO[v][:28].replace("/", "·"))
        ws.append(COLS)
        for c in ws[1]:
            c.font = Font(bold=True)
        for lv, b in g.items():
            x = row(lv, b)
            ws.append(x)
            L.append("| " + " | ".join([str(x[0]), str(x[1]), str(x[2]), pct(x[3]), str(x[4]), pct(x[5]), pct(x[6]), pct(x[7]),
                                        str(x[8]), str(x[9]), pct(x[10]), pct(x[11]), "–" if x[12] is None else f"{x[12]:.1f}",
                                        str(x[13]), x[14]]) + " |")
        L.append("")
    open(md, "w").write("\n".join(L))
    os.makedirs(os.path.dirname(xl), exist_ok=True)
    wb.save(xl)


if __name__ == "__main__":
    main(*sys.argv[1:4])

"""사용자 지시 3: NMRexp '피크 수 = 탄소 등가 부류 수' 집단(470,364)의 선택 편향 점검. 판정은 하지 않는다.
(1) 선택 조건이 정답 구조를 쓰는가: 부류 수는 기록된(정답) 구조에서 센다 → 실제 추론에서는 정답 구조를 모르므로 이 선택을 할 수 없다.
(2) 선택된 집단과 빠진 집단의 기술 통계 비교(탄소 수, 부류 수, 짝지음 표시, 용매, 입체 중심, 대칭 비율).
사용: python nmrexp_selection_bias.py <rows13C.parquet> <요약.json>"""
import json
import sys
import pandas as pd


def desc(d):
    return {"n_unique": int(len(d)), "nC_median": float(d["nC"].median()), "nCcls_median": float(d["nCcls"].median()),
            "symmetry_ratio_mean(nCcls/nC)": round(float((d["nCcls"] / d["nC"]).mean()), 4),
            "coupling_share": round(float(d["jcoup"].fillna(False).astype(bool).mean()), 4),
            "CDCl3_share": round(float((d["solvent"] == "CDCl3").mean()), 4),
            "chiral_ge1_share": round(float((d["chiral"].fillna(0) >= 1).mean()), 4),
            "nC_ge20_share": round(float((d["nC"] >= 20).mean()), 4)}


def main(rowsf, out):
    R = pd.read_parquet(rowsf)
    R = R[R["parse"].astype(bool) & R["elig"].fillna(False).astype(bool) & ~R["in_nmrs_sk"].fillna(False).astype(bool)]
    U = R.drop_duplicates("key")
    eq, lt, gt = U[U["npk"] == U["nCcls"]], U[U["npk"] < U["nCcls"]], U[U["npk"] > U["nCcls"]]
    s = {"population": "eligible, nmrshiftdb2 골격 겹침 없음, 고유 InChIKey (첫 행)",
         "selected_eq": desc(eq), "excluded_lt": desc(lt), "excluded_gt": desc(gt),
         "selected_share_by_nC_bin": {f"{a}-{b}": round(float((U[(U.nC >= a) & (U.nC <= b)]["npk"] == U[(U.nC >= a) & (U.nC <= b)]["nCcls"]).mean()), 4)
                                      for a, b in ((1, 5), (6, 10), (11, 15), (16, 20), (21, 25))}}
    json.dump(s, open(out, "w"), ensure_ascii=False, indent=1)
    print(json.dumps(s, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:3])

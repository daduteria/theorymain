"""E1 보충: NMRexp 13C 적격 행의 조건 칸 실제 값 분포와, 같은 물질 독립 측정(서로 다른 논문) 사이 피크 차이.
판정은 하지 않는다. 사용: python nmrexp_conditions.py <parquet> <rows13C.parquet> <요약.json>"""
import ast, json, random, sys
from collections import Counter
import numpy as np
import pandas as pd
import pyarrow.parquet as pq

UNK = {None, "", "None", "nan", "not_known", "unknown", "N/A"}


def peaks(t):
    try:
        P = ast.literal_eval(t) if t and t != "None" else []
        return sorted({round(float(x[0]), 1) for x in P if isinstance(x, tuple) and isinstance(x[0], (int, float))})
    except Exception:
        return None


def main(pqf, rowsf, out):
    f = pq.ParquetFile(pqf)
    cols = ["Filename", "NMR_type", "NMR_frequency", "NMR_solvent", "NMR_processed", "NMR_note"]
    df = pd.concat([f.read_row_group(g, columns=cols).to_pandas() for g in range(f.num_row_groups)], ignore_index=True)
    c13 = df[df["NMR_type"] == "13C NMR"].reset_index(drop=True)
    R = pd.read_parquet(rowsf)
    assert len(R) == len(c13)
    el = R["parse"].astype(bool) & R["elig"].fillna(False).astype(bool)
    E = c13[el.values].copy()
    E["key"] = R.loc[el, "key"].values
    s = {"eligible_rows": int(len(E))}
    for c in ["NMR_solvent", "NMR_frequency", "NMR_note"]:
        v = E[c].astype(str)
        s[c + "_known"] = int((~v.isin(UNK)).sum())
        s[c + "_top"] = dict(Counter(v).most_common(8))
    s["note_mentions_temperature"] = int(E["NMR_note"].astype(str).str.contains(r"K\b|°C|temp", regex=True).sum())
    # 같은 물질, 서로 다른 논문
    g = E.groupby("key")["Filename"].nunique()
    keys = sorted(g[g >= 2].index)
    random.Random(20261221).shuffle(keys)
    samp = set(keys[:5000])
    S = E[E["key"].isin(samp)].drop_duplicates(["key", "Filename"])
    same_n, diffs, nmismatch, solv_diff = 0, [], 0, 0
    for k, grp in S.groupby("key"):
        rows = grp.head(2)
        a, b = peaks(rows.iloc[0]["NMR_processed"]), peaks(rows.iloc[1]["NMR_processed"])
        if not a or not b:
            continue
        if len(a) != len(b):
            nmismatch += 1
            continue
        same_n += 1
        d = np.abs(np.array(a) - np.array(b))
        diffs.append(float(d.max()))
        solv_diff += rows.iloc[0]["NMR_solvent"] != rows.iloc[1]["NMR_solvent"]
    d = np.array(diffs)
    s["replicate_sample"] = {"keys_sampled": len(samp), "pairs_same_peakcount": same_n, "pairs_diff_peakcount": nmismatch,
                             "pairs_diff_solvent_among_same_count": int(solv_diff),
                             "max_abs_diff_ppm_median": float(np.median(d)), "p90": float(np.percentile(d, 90)),
                             "share_le_0.5ppm": float((d <= 0.5).mean()), "share_gt_2ppm": float((d > 2).mean())}
    json.dump(s, open(out, "w"), ensure_ascii=False, indent=1)
    print(json.dumps(s, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:4])

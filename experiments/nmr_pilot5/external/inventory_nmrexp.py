"""E1: NMRexp 13C 수량·적격성·중복 조사. 판정은 하지 않는다.
사용: python inventory_nmrexp.py <parquet> <keysets.json> <요약.json> <행별 출력.parquet(저장소 밖)>"""
import ast, json, os, sys
from collections import Counter, defaultdict
from multiprocessing import Pool
import pyarrow.parquet as pq
import pandas as pd
from rdkit import Chem, RDLogger

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "nmr_pilot"))
from common import eligible_mol  # noqa: E402  (4차와 같은 대상 조건)

RDLogger.DisableLog("rdApp.*")


def row(args):
    i, smi, solv, freq, proc, note = args
    o = {"row": i, "parse": False}
    m = Chem.MolFromSmiles(smi) if smi else None
    if m is None:
        return o
    try:
        key = Chem.MolToInchiKey(m)
    except Exception:
        key = ""
    if not key:
        return o
    o.update(parse=True, key=key, sk=key[:14], elig=bool(eligible_mol(m)))
    nC = sum(1 for a in m.GetAtoms() if a.GetAtomicNum() == 6)
    ranks = list(Chem.CanonicalRankAtoms(m, breakTies=False))
    o["nC"], o["nCcls"] = nC, len({ranks[a.GetIdx()] for a in m.GetAtoms() if a.GetAtomicNum() == 6})
    try:
        P = ast.literal_eval(proc) if proc and proc != "None" else []
        vals = [float(t[0]) for t in P if isinstance(t, tuple) and isinstance(t[0], (int, float))]
        o["npk"] = len({round(v, 1) for v in vals})
        o["jcoup"] = any(isinstance(t, tuple) and len(t) > 1 and t[1] not in (None, "s") for t in P)
    except Exception:
        o["npk"], o["jcoup"] = None, None
    o["solv"] = solv not in (None, "", "None", "nan")
    o["freq"] = freq not in (None, "", "None", "nan")
    o["note"] = note not in (None, "", "None", "nan")
    try:
        o["chiral"] = len(Chem.FindMolChiralCenters(m, includeUnassigned=True, useLegacyImplementation=True))
    except Exception:
        o["chiral"] = None
    return o


def row_safe(args):
    try:
        return row(args)
    except Exception:
        return {"row": args[0], "parse": False, "error": True}


def main(pqf, ksf, out, rows_out):
    f = pq.ParquetFile(pqf)
    cols = ["Filename", "SMILES", "NMR_type", "NMR_frequency", "NMR_solvent", "NMR_processed", "NMR_note"]
    df = pd.concat([f.read_row_group(g, columns=cols).to_pandas() for g in range(f.num_row_groups)], ignore_index=True)
    types = Counter(df["NMR_type"])
    c13 = df[df["NMR_type"] == "13C NMR"].reset_index()
    args = list(zip(c13["index"], c13["SMILES"], c13["NMR_solvent"], c13["NMR_frequency"], c13["NMR_processed"], c13["NMR_note"]))
    with Pool(4) as p:
        R = p.map(row_safe, args, chunksize=2000)
    R = pd.DataFrame(R)
    R["file"] = c13["Filename"].values
    R["solvent"] = c13["NMR_solvent"].values
    ks = json.load(open(ksf))
    allk, allsk = set(ks["all"]), {k[:14] for k in ks["all"]}
    tr, dev, test, cal = set(ks["train4"]), set(ks["dev"]), set(ks["test"]), set(ks["cal"])
    held, res = set(ks["held_sk"]), set(ks["reserve_sk"])
    ok = R[R["parse"]]
    R.loc[ok.index, "in_nmrs_key"] = ok["key"].isin(allk)
    R.loc[ok.index, "in_nmrs_sk"] = ok["sk"].isin(allsk)
    R.to_parquet(rows_out)
    ok = R[R["parse"]]
    el = ok[ok["elig"]]
    uk = el.drop_duplicates("key")
    files_per_key = el.groupby("key")["file"].nunique()
    disjoint = el[~el["in_nmrs_sk"].astype(bool)]
    udis = disjoint.drop_duplicates("key")
    comp = udis[udis["npk"] == udis["nCcls"]]
    s = {
        "nmr_type_counts": dict(types.most_common(10)), "rows_13C": int(len(c13)), "rows_13C_errors": int(R.get("error", pd.Series(dtype=bool)).fillna(False).sum()),
        "13C_smiles_parsed": int(len(ok)), "13C_unique_inchikey": int(ok["key"].nunique()),
        "13C_unique_skeleton14": int(ok["sk"].nunique()),
        "eligible_rows": int(len(el)), "eligible_unique_inchikey": int(len(uk)), "eligible_unique_skeleton14": int(el["sk"].nunique()),
        "eligible_keys_with_>=2_papers": int((files_per_key >= 2).sum()),
        "eligible_rows_solvent_reported": int(el["solv"].sum()), "eligible_rows_freq_reported": int(el["freq"].sum()),
        "eligible_rows_note_nonempty": int(el["note"].sum()), "eligible_rows_with_coupling": int(el["jcoup"].fillna(False).sum()),
        "eligible_solvent_top": dict(Counter(el["solvent"]).most_common(6)),
        "overlap_unique": {"in_nmrshiftdb2_inchikey": int(uk["key"].isin(allk).sum()),
                           "in_nmrshiftdb2_skeleton14": int(uk["sk"].isin(allsk).sum()),
                           "in_train4": int(uk["key"].isin(tr).sum()), "in_cal": int(uk["key"].isin(cal).sum()),
                           "in_dev": int(uk["key"].isin(dev).sum()), "in_test": int(uk["key"].isin(test).sum()),
                           "in_held_skeleton(1-4차)": int(uk["sk"].isin(held).sum()), "in_X0_reserve_skeleton": int(uk["sk"].isin(res).sum())},
        "disjoint_from_nmrshiftdb2_skeleton14_unique": int(len(udis)),
        "disjoint_peakcount_eq_carbon_classes_unique": int(len(comp)),
        "disjoint_peakcount_lt_classes_unique": int((udis["npk"] < udis["nCcls"]).sum()),
        "disjoint_peakcount_gt_classes_unique": int((udis["npk"] > udis["nCcls"]).sum()),
        "disjoint_unique_skeleton14": int(udis["sk"].nunique()),
    }
    json.dump(s, open(out, "w"), ensure_ascii=False, indent=1)
    print(json.dumps(s, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:5])

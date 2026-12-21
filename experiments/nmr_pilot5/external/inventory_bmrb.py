"""E2: BMRB 대사체 DB 전체 수량 (API 태그 일괄 값으로 집계). 사용: python inventory_bmrb.py <bmrb 폴더> <keysets.json> <요약.json> <행별.csv(저장소 밖)>"""
import json, os, sys
from collections import Counter, defaultdict
from rdkit import Chem, RDLogger
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "nmr_pilot"))
from common import eligible_mol  # noqa: E402
RDLogger.DisableLog("rdApp.*")

B, ksf, out, rows = sys.argv[1:5]
L = json.load(open(f"{B}/list.json"))
A = lambda t: json.load(open(f"{B}/all_{t}.json"))
inchi, atype, aid, amb = A("Chem_comp.InChI_code"), A("Atom_chem_shift.Atom_type"), A("Atom_chem_shift.Atom_ID"), A("Atom_chem_shift.Ambiguity_code")
ename, raw, ctype, cval = A("Experiment.Name"), A("Experiment.Raw_data_flag"), A("Sample_condition_variable.Type"), A("Sample_condition_variable.Val")
field = A("NMR_spectrometer.Field_strength")
ks = json.load(open(ksf)); allk = set(ks["all"]); allsk = {k[:14] for k in ks["all"]}; tr = set(ks["train4"])
R = []
for e in L:
    if not e.startswith("bmse"):
        continue
    o = {"id": e}
    ic = inchi.get(e) or []
    ic = [x for x in ic if isinstance(x, str) and x.startswith("InChI=")]
    o["n_chem_comp"] = len(ic)
    m = Chem.MolFromInchi(ic[0]) if ic else None
    if m is not None:
        o["key"] = Chem.MolToInchiKey(m); o["elig"] = bool(eligible_mol(m))
        ranks = list(Chem.CanonicalRankAtoms(m, breakTies=False))
        o["nC"] = sum(1 for a in m.GetAtoms() if a.GetAtomicNum() == 6)
        o["nCcls"] = len({ranks[a.GetIdx()] for a in m.GetAtoms() if a.GetAtomicNum() == 6})
        o["stereo_specified"] = "/t" in ic[0]
    t, ids, am = atype.get(e) or [], aid.get(e) or [], amb.get(e) or []
    cids = {ids[i] for i in range(min(len(t), len(ids))) if t[i] == "C"}
    o["n_C_assigned_ids"] = len(cids)
    o["C_amb_codes"] = dict(Counter(str(am[i]) for i in range(min(len(t), len(am))) if t[i] == "C"))
    ex = [str(x) for x in (ename.get(e) or [])]
    o["has_1D13C"] = any("13C" in x and x.startswith("1D") for x in ex)
    o["has_DEPT"] = any("DEPT" in x for x in ex); o["has_HSQC"] = any("HSQC" in x for x in ex)
    o["raw_yes"] = "yes" in [str(x) for x in (raw.get(e) or [])]
    ct = [str(x).lower() for x in (ctype.get(e) or [])]
    o["has_temp"], o["has_pH"] = "temperature" in ct, "ph" in ct
    o["field"] = ";".join(sorted({str(x) for x in (field.get(e) or [])}))
    o["in_nmrs_key"] = o.get("key") in allk; o["in_nmrs_sk"] = (o.get("key") or "")[:14] in allsk; o["in_train4"] = o.get("key") in tr
    R.append(o)
keys = Counter(o.get("key") for o in R if o.get("key"))
for o in R:
    o["replicates_same_key"] = keys.get(o.get("key"), 0)
withC = [o for o in R if o["n_C_assigned_ids"] > 0]
full = [o for o in withC if o.get("nCcls") and o["n_C_assigned_ids"] >= o["nCcls"]]
el = [o for o in full if o.get("elig")]
uel = {o["key"]: o for o in el}
s = {"entries_total": len(L), "bmse_experimental": len(R), "bmst_theoretical": sum(1 for e in L if e.startswith("bmst")),
     "bmse_with_inchi": sum(1 for o in R if o.get("key")), "bmse_multi_component": sum(1 for o in R if o["n_chem_comp"] > 1),
     "bmse_with_raw_data_flag": sum(o["raw_yes"] for o in R), "bmse_with_1D13C_exp": sum(o["has_1D13C"] for o in R),
     "bmse_with_DEPT": sum(o["has_DEPT"] for o in R), "bmse_with_HSQC": sum(o["has_HSQC"] for o in R),
     "bmse_with_temperature": sum(o["has_temp"] for o in R), "bmse_with_pH": sum(o["has_pH"] for o in R),
     "bmse_with_13C_assigned_shifts": len(withC), "13C_assigned_cover_all_carbon_classes": len(full),
     "...and_eligible_mol": len(el), "...unique_inchikey": len(uel),
     "...unique_in_nmrshiftdb2_inchikey": sum(1 for o in uel.values() if o["in_nmrs_key"]),
     "...unique_in_nmrshiftdb2_skeleton14": sum(1 for o in uel.values() if o["in_nmrs_sk"]),
     "...unique_disjoint_skeleton14": sum(1 for o in uel.values() if not o["in_nmrs_sk"]),
     "...unique_with_1D13C_raw": sum(1 for o in uel.values() if o["has_1D13C"] and o["raw_yes"]),
     "inchikeys_with_>=2_bmse": sum(1 for k, v in keys.items() if v >= 2),
     "C_ambiguity_codes_all": dict(sum((Counter(o["C_amb_codes"]) for o in withC), Counter())),
     "field_MHz_top": dict(Counter(o["field"] for o in R).most_common(6))}
json.dump(s, open(out, "w"), ensure_ascii=False, indent=1)
import csv
with open(rows, "w", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=sorted({k for o in R for k in o})); w.writeheader(); [w.writerow(o) for o in R]
print(json.dumps(s, ensure_ascii=False, indent=1))

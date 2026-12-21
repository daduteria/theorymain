"""E4: BMRB 대사체(bmse) → ChEBI → Rhea 연결 수. 연결은 관측도 검증도 아니다.
사용: python bmrb_bio_links.py <bmrb_rows.csv> <bmrb_chebi.json> <chebi_structures.tsv.gz> <rhea_all.tsv> <요약.json>
연결 방식 3가지: (a) BMRB가 적은 ChEBI 번호가 Rhea에 그대로 있음, (b) InChIKey 앞 25자(연결+입체, 양성자화 표시 제외)가 같은
ChEBI 항목이 Rhea에 있음, (c) 앞 14자(연결 구조만, 입체 무시)가 같은 ChEBI 항목이 Rhea에 있음."""
import csv, gzip, json, sys
csv.field_size_limit(10**9)


def main(rowsf, bcf, chf, rhf, out):
    rows = list(csv.DictReader(open(rowsf)))
    bc = json.load(open(bcf))
    rc = {}
    for l in open(rhf).readlines()[1:]:
        r, c = l.rstrip("\n").split("\t")
        for x in c.split(";"):
            if x:
                rc.setdefault(x.replace("CHEBI:", ""), set()).add(r)
    k25, k14 = {}, {}
    with gzip.open(chf, "rt") as fh:
        for d in csv.DictReader(fh, delimiter="\t"):
            k, cid = d.get("standard_inchi_key") or "", d["compound_id"]
            if len(k) == 27 and cid in rc:
                k25.setdefault(k[:25], set()).add(cid)
                k14.setdefault(k[:14], set()).add(cid)
    n = {"bmse_rows": 0, "with_inchikey": 0, "bmrb_chebi_link": 0, "a_direct_id_in_rhea": 0,
         "b_key25_in_rhea": 0, "c_key14_in_rhea": 0, "any": 0, "b_or_c_but_not_a": 0}
    rx = set()
    eligible = {"elig_unique_keys": set(), "elig_keys_b": set()}
    for r in rows:
        n["bmse_rows"] += 1
        key = r["key"]
        a = any(i in rc for i in bc.get(r["id"], []))
        n["bmrb_chebi_link"] += r["id"] in bc
        b = bool(key) and key[:25] in k25
        c = bool(key) and key[:14] in k14
        n["with_inchikey"] += bool(key)
        n["a_direct_id_in_rhea"] += a
        n["b_key25_in_rhea"] += b
        n["c_key14_in_rhea"] += c
        n["any"] += a or b or c
        n["b_or_c_but_not_a"] += (b or c) and not a
        if b:
            for cid in k25[key[:25]]:
                rx |= rc[cid]
        if r["elig"] == "True" and key:
            eligible["elig_unique_keys"].add(key)
            if b:
                eligible["elig_keys_b"].add(key)
    n["rhea_reactions_reached_via_b"] = len(rx)
    n["eligible_unique_keys"] = len(eligible["elig_unique_keys"])
    n["eligible_unique_keys_b"] = len(eligible["elig_keys_b"])
    n["note"] = "Rhea는 pH 7.3 주 미세종(이온형) ChEBI 번호를 쓰고 BMRB는 중성형 번호를 적는 일이 많아 (a)는 작게 나온다"
    json.dump(n, open(out, "w"), ensure_ascii=False, indent=1)
    print(json.dumps(n, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:6])

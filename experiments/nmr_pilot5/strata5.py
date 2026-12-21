"""NMR 5차 단계 B: 화합물별 층 변수 계산 (PLAN.md 3절).
사용: python strata5.py <test_B.json> <출력 strata.json>
SMILES에서 RDKit으로만 계산한다. 판정 규칙·예측기는 건드리지 않는다."""
import json, sys
from rdkit import Chem, RDLogger
from rdkit.Chem import Descriptors

RDLogger.DisableLog("rdApp.*")

FG = {
    "알코올": "[CX4][OX2H]",
    "페놀": "c[OX2H]",
    "아민": "[NX3;!$(N-C=[O,S,N]);!$(N-[a]);!$(N-S(=O)=O);!$([N]-[N,O])]",
    "아마이드": "C(=O)[NX3]",
    "카복실산": "[CX3](=O)[OX2H1,OX1-]",
    "에스터": "[#6][CX3](=O)[OX2][#6]",
    "케톤": "[#6][CX3](=O)[#6]",
    "알데하이드": "[CX3H1](=O)",
    "에터": "[OD2]([#6;!$(C=O)])[#6;!$(C=O)]",
    "할로젠": "[F,Cl,Br,I]",
    "나이트릴": "C#N",
    "나이트로": "[N+](=O)[O-]",
    "황 포함": "[#16]",
    "인 포함": "[#15]",
}
FGP = {k: Chem.MolFromSmarts(v) for k, v in FG.items()}
AA = Chem.MolFromSmarts("[NX3,NX4+][CX4][CX3](=O)[OX2H,OX1-,OX2,NX3]")
ACID = Chem.MolFromSmarts("[CX3](=O)[OX2H1,OX1-]")
AROM_HET = Chem.MolFromSmarts("[a;!c]")
CO = Chem.MolFromSmarts("[#6]=O")


def bin_(x, edges, labels):
    for e, l in zip(edges, labels):
        if x < e:
            return l
    return labels[-1]


def strata(rec):
    s = rec["smiles"]
    m = Chem.MolFromSmiles(s)
    out = {"id": rec["id"]}
    if m is None:
        out["parse_error"] = True
        return out
    nC = sum(1 for a in m.GetAtoms() if a.GetAtomicNum() == 6)
    mw = Descriptors.MolWt(m)
    out["mw"] = bin_(mw, [100, 250, 500], ["<100", "100–<250", "250–<500", "≥500"])
    out["nC"] = "0" if nC == 0 else bin_(nC, [6, 11, 21, 31], ["1–5", "6–10", "11–20", "21–30", "≥31"])
    out["fg"] = [k for k, p in FGP.items() if m.HasSubstructMatch(p)]
    nst = len(Chem.FindMolChiralCenters(m, includeUnassigned=True, useLegacyImplementation=False))
    out["stereo"] = "0" if nst == 0 else ("1" if nst == 1 else "≥2")
    Chem.FindPotentialStereoBonds(m, cleanIt=False)
    ez = any(b.GetStereo() != Chem.BondStereo.STEREONONE for b in m.GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE)
    out["ez"] = "있음" if ez else "없음"
    nr = m.GetRingInfo().NumRings()
    out["ring"] = "사슬" if nr == 0 else ("고리 1개" if nr == 1 else "고리 여럿")
    nar = sum(1 for a in m.GetAtoms() if a.GetAtomicNum() == 6 and a.GetIsAromatic())
    ar = nar / nC if nC else 0.0
    out["arom"] = "0" if ar == 0 else ("(0,0.5)" if ar < 0.5 else "≥0.5")
    ranks = list(Chem.CanonicalRankAtoms(m, breakTies=False))
    uC = len({ranks[a.GetIdx()] for a in m.GetAtoms() if a.GetAtomicNum() == 6})
    sym = 1 - uC / nC if nC else 0.0
    out["sym"] = "0" if sym == 0 else ("(0,0.3)" if sym < 0.3 else "≥0.3")
    c = rec.get("cons")
    if c:
        d = c["n_obs"] - c["n_pred"]
        out["peakdiff"] = "<0" if d < 0 else ("0" if d == 0 else ">0")
    else:
        out["peakdiff"] = "없음"
    mr = rec["min_r"]
    out["min_r"] = "0(범위 밖)" if not mr else (str(mr) if mr < 4 else "≥4")
    sv = rec["solvent"]
    out["solvent"] = ("미기록" if sv == "unknown" else "CDCl3" if "CDCl3" in sv else "DMSO-d6" if "DMSO" in sv
                      else "CD3OD" if "CD3OD" in sv else "D2O" if "D2O" in sv else "기타")
    nst_all = nst
    if nC == 0:
        cls = "탄소 없음"
    elif "*" in s:
        cls = "고분자"
    elif mw >= 500 and nst_all >= 3:
        cls = "복잡 천연물"
    elif m.HasSubstructMatch(AA):
        cls = "아미노산·유도체"
    elif nr == 0 and nC >= 8 and m.HasSubstructMatch(ACID):
        cls = "지방산"
    elif m.HasSubstructMatch(AROM_HET):
        cls = "헤테로고리·의약품"
    elif nar > 0 or m.HasSubstructMatch(CO):
        cls = "방향족·카보닐"
    else:
        cls = "단순 지방족"
    out["cls"] = cls
    out["skel"] = Chem.MolToInchiKey(m)[:14] if Chem.MolToInchiKey(m) else s
    return out


if __name__ == "__main__":
    recs = json.load(open(sys.argv[1]))
    rows = [strata(r) for r in recs]
    json.dump(rows, open(sys.argv[2], "w"), ensure_ascii=False)
    print("화합물", len(rows), "파싱 실패", sum(1 for r in rows if r.get("parse_error")))

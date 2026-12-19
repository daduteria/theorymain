"""NMR 사전 실험 공용 함수: 읽기, 원자 환경 해시, 예측기, 대안 생성.

사전등록: PREREG.md. 외부 의존: rdkit, numpy.
"""
import statistics
from rdkit import Chem, RDLogger
from rdkit.Chem.MolStandardize import rdMolStandardize

RDLogger.DisableLog("rdApp.*")

ALLOWED = {1, 6, 7, 8, 9, 16, 17, 35}
MAX_R = 4
MIN_SUPPORT = 3


# ---------- 읽기 ----------
def read_records(path):
    """(id, mol(수소 제거), {탄소 idx: 이동}) 를 낸다. 13C 0 스펙트럼이 없으면 shifts={}"""
    sup = Chem.SDMolSupplier(path, removeHs=False, sanitize=True)
    for m in sup:
        if m is None:
            continue
        props = m.GetPropsAsDict()
        rid = str(props.get("nmrshiftdb2 ID", "")).strip()
        key = str(props.get("INChI key", "")).strip()
        spec = props.get("Spectrum 13C 0")
        # 원래 번호 → 수소 제거 후 번호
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


def skeleton(key):
    return key[:14]


def fill_by_symmetry(mol, shifts):
    """대칭으로 같은 탄소에 배정이 하나만 있으면 복사한다. 모든 탄소가 채워지면 dict, 아니면 None"""
    ranks = list(Chem.CanonicalRankAtoms(mol, breakTies=False))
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


def eligible_mol(mol):
    n = mol.GetNumAtoms()
    if n < 6 or n > 25:
        return False
    for a in mol.GetAtoms():
        if a.GetAtomicNum() not in ALLOWED or a.GetFormalCharge() != 0:
            return False
    return True


# ---------- 원자 환경 (WL 해시, 입체 정보 없음) ----------
def env_ids(mol):
    """ids[r][atom] — 반경 r 결합까지의 환경 해시"""
    base = []
    for a in mol.GetAtoms():
        base.append(hash((a.GetAtomicNum(), int(a.GetIsAromatic()), a.GetTotalNumHs(),
                          a.GetFormalCharge(), a.GetDegree(), int(a.IsInRing()))))
    ids = [base]
    nbrs = [[(int(b.GetBondTypeAsDouble() * 2), b.GetOtherAtomIdx(a.GetIdx())) for b in a.GetBonds()]
            for a in mol.GetAtoms()]
    for _ in range(MAX_R):
        prev = ids[-1]
        ids.append([hash((prev[i], tuple(sorted((bt, prev[j]) for bt, j in nbrs[i]))))
                    for i in range(len(prev))])
    return ids


def carbon_class(atom):
    if atom.GetIsAromatic():
        return "aromatic"
    h = atom.GetHybridization()
    if h == Chem.HybridizationType.SP3:
        return "sp3"
    if h == Chem.HybridizationType.SP2:
        return "sp2"
    if h == Chem.HybridizationType.SP:
        return "sp"
    return "sp3"


# ---------- 예측기 ----------
class Predictor:
    def __init__(self):
        self.tab = [dict() for _ in range(MAX_R + 1)]
        self._med = None

    def add(self, mol, shifts):
        ids = env_ids(mol)
        for j, v in shifts.items():
            for r in range(MAX_R + 1):
                self.tab[r].setdefault(ids[r][j], []).append(v)

    def freeze(self):
        self._med = [{k: (statistics.median(v), len(v)) for k, v in t.items() if len(v) >= MIN_SUPPORT}
                     for t in self.tab]
        self.tab = None

    def predict(self, mol):
        """{탄소 idx: (예측값, r_used, 근거 수, 탄소 종류)}"""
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


# ---------- 대안 생성 ----------
def canon(mol, iso=False):
    return Chem.MolToSmiles(mol, isomericSmiles=iso)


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
        return []  # meso 등
    return [("거울상", m)]


def alternatives(mol):
    return positional_isomers(mol) + tautomers(mol) + protonation_states(mol) + enantiomer(mol)


CONTROLS = {
    "위치 이성질체": "HMBC·HSQC (탄소-수소 연결로 치환 위치 확인)",
    "호변이성체": "용매·온도 변경, 1H·15N NMR",
    "양성자화 상태": "pH(pD) 적정",
    "거울상": "키랄 분석 (키랄 이동 시약, 키랄 HPLC)",
}

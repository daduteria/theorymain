"""PREREG_A 3절 사례 시험. A-7 갈림 있음/없음(거부 사례), A-6 단조·불변, 새 기준 인용 검증.
사용: python test_a5.py"""
import os
import sys
import json

from arules5 import heterotopic5, consistency5, a6_search
from common4 import Chem
import rules4

_here = os.path.dirname(os.path.abspath(__file__))
for c in json.load(open(os.path.join(_here, "criteria5.json"), encoding="utf-8"))["criteria"]:
    rules4.CRIT[(c["id"], c["version"])] = c

fail = 0


def check(name, cond):
    global fail
    print(("OK   " if cond else "실패 ") + name)
    fail += not cond


def methyl_split(smi):
    m = Chem.MolFromSmiles(smi)
    ranks = list(Chem.CanonicalRankAtoms(m, breakTies=False))
    groups = {}
    for a in m.GetAtoms():
        if a.GetAtomicNum() == 6 and a.GetTotalNumHs() == 3 and not any(n.GetAtomicNum() == 7 for n in a.GetNeighbors()):
            groups.setdefault(ranks[a.GetIdx()], []).append(a.GetIdx())
    return [heterotopic5(m, g) for g in groups.values() if len(g) >= 2]


check("A-7 N,N-다이에틸아세트아마이드 β CH3 갈림", "amide-rotation-beta" in methyl_split("CCN(CC)C(C)=O"))
check("A-7 N,N-다이아이소프로필폼아마이드 β CH3 갈림", "amide-rotation-beta" in methyl_split("CC(C)N(C(C)C)C=O"))
check("A-7 거부: 트라이에틸아민", all(r is None for r in methyl_split("CCN(CC)CC")))
check("A-7 거부: N,N'-다이에틸유레아(에틸이 서로 다른 N-H)", all(r is None for r in methyl_split("CCNC(=O)NCC")) and methyl_split("CCNC(=O)NCC") != [])
check("A-7 거부: 다이에틸 에테르", all(r is None for r in methyl_split("CCOCC")))
check("A-7 거부: 3-펜탄온", all(r is None for r in methyl_split("CCC(=O)CC")))


class FakeModel:
    def __init__(self, p):
        self.p = p

    def prob(self, d, k):
        return self.p


mol = Chem.MolFromSmiles("CCCC")
# 피크: (값, r, s, 원자, 갈림 묶음)
pk = [(10.0, 3, 1.0, 0, None), (11.0, 3, 1.0, 1, None), (12.0, 3, 1.0, 2, None), (30.0, 3, 1.0, 3, None)]
obs = [10.5, 12.0, 30.0]
r4 = consistency5(obs, pk, 1.0, mol, FakeModel(0.5), 0.01, False)
r6 = consistency5(obs, pk, 1.0, mol, FakeModel(0.5), 0.01, True)
check("A-6 단조: 4차 일치면 A-6 일치", r4["consistent"] and r6["consistent"])
r4 = consistency5(obs, pk, 1.0, mol, FakeModel(0.001), 0.01, False)
r6 = consistency5(obs, pk, 1.0, mol, FakeModel(0.001), 0.01, True)
check("A-6 거부: 모든 구조 P < α면 불일치", (not r4["consistent"]) and (not r6["consistent"]))
r6 = consistency5([50.0, 60.0, 70.0], pk, 1.0, mol, FakeModel(0.5), 0.01, True)
check("A-6 거부: M > T는 그대로 불일치(문턱 불변)", (not r6["consistent"]) and r6["reason"].startswith("이동값"))
# 순서 역전: 실제 겹침은 10.0과 12.0(이웃 아님). 4차는 이웃 쌍 확률만 본다.
class PairModel:
    def prob(self, d, k):
        return 0.5 if abs(d) > 1.5 else 0.001      # 이웃 쌍(|d| = 1)은 낮고, 10–12(|d| = 2)는 높다


pk2 = [(10.0, 3, 1.0, 0, None), (11.0, 3, 1.0, 1, None), (12.0, 3, 1.0, 2, None)]
obs2 = [10.9, 11.1]
r4 = consistency5(obs2, pk2, 1.0, mol, PairModel(), 0.01, False)
r6 = consistency5(obs2, pk2, 1.0, mol, PairModel(), 0.01, True)
check("A-6 순서 역전 구조를 찾음(4차 불일치 → A-6 일치)", (not r4["consistent"]) and r6["consistent"])

rec = {"method": {"nucleus": "13C", "dimensionality": 1}, "observation": {}, "method_id": "1D-13C", "alt_kind": None,
       "candidate_role": "true", "result": "일치", "purpose": "judgment",
       "criteria": [{"id": "OVERLAP", "version": 4}, {"id": "PEAKCOUNT", "version": 4}]}
check("새 기준 인용 기록은 R-E 통과", not [e for e in rules4.validate_judgment(rec) if e.startswith("R-E")])
rec["criteria"] = [{"id": "OVERLAP", "version": 9}]
check("거부: 등록부에 없는 판 인용", any(e.startswith("R-E") for e in rules4.validate_judgment(rec)))
print("실패", fail)
sys.exit(1 if fail else 0)

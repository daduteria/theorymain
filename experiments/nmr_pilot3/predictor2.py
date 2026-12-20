"""예측기 v2: 원자 중심 껍질 조성 특징 + 그래디언트 부스팅 회귀.

1·2차 예측기(같은 환경 해시의 중앙값)는 환경이 정확히 일치해야만 값을 낸다. 그래서 대안 구조(학습에 없는 환경)가
대부분 보류되었다. v2는 거리 0–4 껍질에 있는 원자 종류의 개수로 일반화한다. 적용 범위 표시는 1·2차의 r_used를
그대로 쓴다(환경이 학습 자료와 몇 결합까지 정확히 일치하는가). 학습 자료는 실험이 나눈 학습 묶음뿐이다(누수 없음).
"""
import os
import sys
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "nmr_pilot"))
from common import Chem, Predictor, carbon_class  # noqa: E402

SHELLS = 5          # 거리 0..4
BINS = 48           # 원자 종류 해시 칸
SEED = 20261221


def _code(a):
    # 정수 튜플 hash는 실행마다 같다 (1차 WALKTHROUGH 참고)
    return hash((a.GetAtomicNum(), int(a.GetIsAromatic()), a.GetTotalNumHs(), a.GetFormalCharge(),
                 a.GetDegree(), int(a.IsInRing()))) % BINS


def features(mol):
    """{탄소 idx: 특징 벡터}"""
    D = Chem.GetDistanceMatrix(mol)
    codes = [_code(a) for a in mol.GetAtoms()]
    ri = mol.GetRingInfo()
    out = {}
    for a in mol.GetAtoms():
        if a.GetAtomicNum() != 6:
            continue
        i = a.GetIdx()
        v = np.zeros(SHELLS * BINS + 8, dtype=np.float32)
        for j, dj in enumerate(D[i]):
            if dj < SHELLS:
                v[int(dj) * BINS + codes[j]] += 1
        base = SHELLS * BINS
        v[base] = a.GetTotalNumHs()
        v[base + 1] = a.GetDegree()
        v[base + 2] = int(a.GetIsAromatic())
        v[base + 3] = a.GetFormalCharge()
        v[base + 4] = {"sp3": 0, "sp2": 1, "sp": 2, "aromatic": 3}[carbon_class(a)]
        v[base + 5] = min((s for s in range(3, 9) if ri.IsAtomInRingOfSize(i, s)), default=0)
        v[base + 6] = sum(1 for n in a.GetNeighbors() if n.GetAtomicNum() not in (1, 6))
        v[base + 7] = sum(b.GetBondTypeAsDouble() for b in a.GetBonds())
        out[i] = v
    return out


class Predictor2:
    """predict(mol) → {탄소 idx: (예측값, r_used, 근거 수, 탄소 종류)} — 1·2차와 같은 꼴"""

    def __init__(self):
        self.scope = Predictor()     # 적용 범위 표시(r_used)만 쓴다
        self._X, self._y = [], []

    def add(self, mol, shifts):
        self.scope.add(mol, shifts)
        f = features(mol)
        for j, v in shifts.items():
            self._X.append(f[j])
            self._y.append(v)

    def freeze(self):
        self.scope.freeze()
        X, y = np.array(self._X), np.array(self._y)
        self._X = self._y = None
        self.model = HistGradientBoostingRegressor(loss="absolute_error", max_iter=600, learning_rate=0.1,
                                                   max_leaf_nodes=63, random_state=SEED)
        self.model.fit(X, y)

    def predict(self, mol):
        sc = self.scope.predict(mol)
        f = features(mol)
        idx = sorted(f)
        vals = self.model.predict(np.array([f[i] for i in idx]))
        return {i: (float(v), sc[i][1], sc[i][2], sc[i][3]) for i, v in zip(idx, vals)}

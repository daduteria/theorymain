"""5차 탐색 실험 공용: 4차 나누기 재현, 확증 예약(X0), 기록 캐시.
4차 파일은 읽기만 한다(import)."""
import hashlib
import os
import pickle
import random
import sys

_here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(_here, "..", "nmr_pilot4"))
sys.path.insert(0, os.path.join(_here, "..", "nmr_pilot3"))
from build4 import SEED, N_CAL, N_MAIN, N_EXT, N_P3, N_TEST  # noqa: E402
from build3 import select  # noqa: E402
from common4 import read_records2, skeleton  # noqa: E402

N_CONFIRM = 3000


def hmod(tag, sk, m):
    return int(hashlib.sha256(f"{tag}|{sk}".encode()).hexdigest()[:8], 16) % m


def load_recs(sd, cache):
    if os.path.exists(cache):
        return pickle.load(open(cache, "rb"))
    recs = list(read_records2(sd))
    pickle.dump(recs, open(cache, "wb"))
    return recs


def splits(recs):
    """build4.main과 같은 순서로 나눈다. 반환: dict"""
    excluded = {r[0] for r in recs if r[4]["provenance"] == "program-tagged"}
    by_skel = {}
    for i, rec in enumerate(recs):
        by_skel.setdefault(skeleton(rec[1]), []).append(i)
    skels = sorted(by_skel)
    random.Random(SEED).shuffle(skels)
    need = N_CAL + N_MAIN + N_EXT
    sel1 = select(recs, by_skel, skels, set(), need)
    sel2 = select(recs, by_skel, skels, excluded, need)
    used = {sk for sk, _ in sel1} | {sk for sk, _ in sel2}
    dev = select(recs, by_skel, skels, excluded, N_P3, skip=frozenset(used))
    used |= {sk for sk, _ in dev}
    test = select(recs, by_skel, skels, excluded, N_TEST, skip=frozenset(used))
    held = used | {sk for sk, _ in test}
    reserve = {sk for sk in skels if sk not in held and hmod("NMP5-CONFIRM", sk, 4) == 0}
    confirm = select(recs, by_skel, [s for s in skels if s in reserve], excluded, N_CONFIRM)
    return {"excluded": excluded, "by_skel": by_skel, "skels": skels, "cal": sel2[:N_CAL], "dev": dev, "test": test,
            "held": held, "reserve": reserve, "confirm": confirm}

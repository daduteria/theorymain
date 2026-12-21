"""nmrshiftdb2 쪽 중복 검사용 키 집합(InChIKey 전체, 앞 14자)을 만든다. 저장소 밖에 쓴다.
사용: python keysets.py <recs.pkl> <출력.json>"""
import json, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from xcommon5 import load_recs, splits
from common4 import skeleton
recs = load_recs(None, sys.argv[1]); S = splits(recs)
K = lambda idx: sorted({recs[i][1] for _, i in idx})
train = sorted({key for rid, key, mol, sh, m, o in recs if sh and rid not in S["excluded"] and skeleton(key) not in S["held"]})
out = {"all": sorted({r[1] for r in recs}), "train4": train, "cal": K(S["cal"]), "dev": K(S["dev"]), "test": K(S["test"]),
       "held_sk": sorted(S["held"]), "reserve_sk": sorted(S["reserve"]), "confirm": K(S["confirm"])}
json.dump(out, open(sys.argv[2], "w"))
print({k: len(v) for k, v in out.items()})

"""CQ5: 시드 5개(20261221, 1, 2, 3, 4)로 G1 예측기를 다시 만들어, 확증 후보 분자의 예측 피크가 바이트까지 같은지 본다.
확증 묶음의 실측값·판정은 보지 않는다(구조만). 다르면 그 시드로 판정까지 돌려야 한다(PREREG_CONFIRM 3절).
사용: python seed_check.py <recs.pkl> <저장소 밖 폴더> <요약.json>"""
import hashlib
import json
import os
import pickle
import subprocess
import sys

_here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(_here, ".."))
from xcommon5 import load_recs, splits  # noqa: E402
from judge5 import Config5  # noqa: E402

cache, outdir, summ = sys.argv[1:4]
recs = load_recs(None, cache)
S = splits(recs)
mols = [recs[i][2] for _, i in S["confirm"]]
res = {}
for seed in (20261221, 1, 2, 3, 4):
    pk = os.path.join(outdir, f"build5_s{seed}.pkl")
    if not os.path.exists(pk):
        subprocess.run([sys.executable, os.path.join(_here, "..", "build5.py"), cache, pk, str(seed)], check=True)
    d = pickle.load(open(pk, "rb"))
    cfg = Config5(json.load(open(os.path.join(_here, "FREEZE.json")))["config"], d)
    h = hashlib.sha256(json.dumps([[t[0] for t in cfg.peaks(m)[0]] for m in mols] + [cfg.T, sorted(map(str, d["em"].items())), sorted(map(str, cfg.model.table().items()))]).encode()).hexdigest()
    res[str(seed)] = {"pred_peaks_T_errmap_sha256": h, "T": cfg.T}
out = {"seeds": res, "all_identical": len({v["pred_peaks_T_errmap_sha256"] for v in res.values()}) == 1}
json.dump(out, open(summ, "w"), ensure_ascii=False, indent=1)
print(json.dumps(out, ensure_ascii=False, indent=1))

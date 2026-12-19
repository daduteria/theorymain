"""확장 시험에서 고른 사례의 그림 (기술용, 판정에는 영향 없음). 사용: python extra_figs.py <build.pkl> <id>..."""
import pickle, sys, os
from build import make_smap
from judge import judge_one, plot, VERDICT_EN
d = pickle.load(open(sys.argv[1], "rb"))
smap = make_smap(d["errmap"])
want = set(sys.argv[2:])
for sk, rid, mol, f in d["ext"]:
    if rid in want:
        r = judge_one(rid, mol, f, d["pred"], smap, d["T"])
        for p in r["pairs"]:
            p["verdict_en"] = VERDICT_EN[p["verdict"]]
        plot(r, d["T"], os.path.join("figures", f"ext_{rid}.png"))
        print("그림:", rid)

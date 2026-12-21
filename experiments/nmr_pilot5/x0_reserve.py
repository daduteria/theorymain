"""X0: 확증 예약 골격 떼어 두기 (PREREG_X 2절). 예약 기록은 열지 않는다(select 조건 검사만).
사용: python x0_reserve.py <sd> <캐시.pkl> <저장소 밖 출력 폴더> <저장소 안 요약.json>"""
import hashlib
import json
import sys
from xcommon5 import load_recs, splits

sd, cache, outdir, summ = sys.argv[1:5]
recs = load_recs(sd, cache)
S = splits(recs)
res_list = sorted(S["reserve"])
conf_ids = [recs[i][0] for _, i in S["confirm"]]
open(f"{outdir}/reserve_skeletons.txt", "w").write("\n".join(res_list) + "\n")
open(f"{outdir}/confirm_ids.txt", "w").write("\n".join(conf_ids) + "\n")
sha = lambda p: hashlib.sha256(open(p, "rb").read()).hexdigest()
unused = len([s for s in S["skels"] if s not in S["held"]])
out = {"records": len(recs), "skeletons_total": len(S["skels"]), "skeletons_unused_by_pilot1_4": unused,
       "reserve_skeletons": len(res_list), "confirm_candidates": len(conf_ids),
       "reserve_records": sum(len(S["by_skel"][s]) for s in res_list),
       "sha256_reserve_skeletons_txt": sha(f"{outdir}/reserve_skeletons.txt"),
       "sha256_confirm_ids_txt": sha(f"{outdir}/confirm_ids.txt"),
       "check_dev_test_sizes": [len(S["dev"]), len(S["test"])],
       "check_overlap_reserve_held": len(S["reserve"] & S["held"])}
json.dump(out, open(summ, "w"), ensure_ascii=False, indent=1)
print(json.dumps(out, ensure_ascii=False))

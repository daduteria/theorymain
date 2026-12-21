"""PREREG_6C 3.1 평가 기록 선정 규칙을 그대로 실행하고 내려받는다(저장소 밖). 개발 5엔트리도 procs·1r을 받는다.
사용: python select_eval6.py <5차 bmrb 목록 폴더(all_*.json)> <내려받기 폴더> <선정 기록 json>"""
import hashlib
import json
import os
import sys
import time
import urllib.request

BASE = "https://bmrb.io/ftp/pub/bmrb/metabolomics/entry_directories/{id}/nmr/set01/13C/"
FILES = ["fid", "acqus", "pdata/1/procs", "pdata/1/1r"]
DEV = ["bmse000016", "bmse000028", "bmse000076", "bmse000236", "bmse000994"]
N_EVAL = 12


def fetch(url, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    for k in range(4):
        try:
            with urllib.request.urlopen(url, timeout=60) as r, open(dest, "wb") as fh:
                fh.write(r.read())
            return True, None
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return False, "404"
            err = f"HTTP {e.code}"
        except Exception as e:  # 네트워크 오류는 재시도
            err = type(e).__name__
        time.sleep(2 ** k)
    return False, err


def get_entry(eid, root):
    out = {}
    for f in FILES:
        ok, err = fetch(BASE.format(id=eid) + f, os.path.join(root, eid, "13C", f))
        out[f] = ok if ok else err
        if not ok:
            break
    return out


if __name__ == "__main__":
    lst, root, rec = sys.argv[1:4]
    exp = json.load(open(os.path.join(lst, "all_Experiment.Name.json")))
    typ = json.load(open(os.path.join(lst, "all_Atom_chem_shift.Atom_type.json")))
    pop = sorted(e for e, names in exp.items() if any(n.strip() == "1D 13C" for n in names) and "C" in typ.get(e, []))
    order = sorted(pop, key=lambda e: hashlib.sha256(("NMP6-SIGEVAL|" + e).encode()).hexdigest())
    log = {"population": len(pop), "rule": "PREREG_6C 3.1", "tried": [], "selected": []}
    for e in order:
        if e in DEV:
            continue
        st = get_entry(e, root)
        log["tried"].append({"id": e, "files": st})
        if all(v is True for v in st.values()) and len(st) == len(FILES):
            log["selected"].append(e)
        if len(log["selected"]) >= N_EVAL:
            break
    log["dev"] = {e: get_entry(e, root) for e in DEV}
    json.dump(log, open(rec, "w"), indent=1)
    print(log["population"], len(log["tried"]), log["selected"])

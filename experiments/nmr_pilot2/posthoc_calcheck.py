import sys, pickle, json, random
sys.path.insert(0, '.')
from common2 import *
from build import make_smap, SEED, N_CAL
d = pickle.load(open(sys.argv[1], 'rb'))
smap = make_smap(d['errmap']); T = d['T']; pred = d['pred']
# 보정 묶음은 pkl에 없으므로 같은 방식으로 다시 뽑는다
recs = list(read_records2(sys.argv[2]))
excl = {r[0] for r in recs if r[4]['provenance'] == 'program-tagged'}
by = {}
for i, r in enumerate(recs): by.setdefault(skeleton(r[1]), []).append(i)
sk = sorted(by); random.Random(SEED).shuffle(sk)
cal = []
for s in sk:
    if len(cal) >= N_CAL: break
    for i in by[s]:
        rid, key, mol, sh, m, o = recs[i]
        if rid in excl or not sh or not eligible_mol(mol) or fill_by_symmetry(mol, sh) is None or not alternatives(mol): continue
        cal.append(i); break
from collections import Counter
c = Counter(); ex = []
for i in cal:
    mol, sh = recs[i][2], recs[i][3]
    pk, ok = predicted_peaks(mol, pred, smap)
    if not ok: continue
    r = consistency(distinct_peaks(sh.values()), pk, T)
    c[r['reason'] or '일치'] += 1
    if not r['consistent'] and r['M'] is None or '겹침' in r['reason']: ex.append((recs[i][0], canon(mol), r['reason'], r['n_obs'], r['n_pred']))
print(dict(c)); print(ex)
# 1차와 겹치는 시험 화합물
p1 = {r['id'] for n in ('main','ext') for r in json.load(open(f'../nmr_pilot/results/{n}.json'))}
for n in ('main','ext'):
    ids = {e[1] for e in d[n]}; print(n, len(ids), '1차와 겹침', len(ids & p1))

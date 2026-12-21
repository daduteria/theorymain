#!/bin/bash
S=/tmp/claude-0/s/746935585733/scratchpad; P=$S/nmrenv/bin/python
cd /home/user/theorymain/experiments/nmr_pilot5
$P x0_reserve.py $S/nmrdata/nmrshiftdb2withsignals.sd $S/x5/recs.pkl $S/x5 results/x0_summary.json > $S/x5/x0.log 2>&1
jobs_list=""
for g in G0 G1 G2; do for s in 20261221 1 2 3 4; do jobs_list="$jobs_list $g:$s:"; done; done
jobs_list="$jobs_list G0:20261221:rep G1:20261221:rep"
echo $jobs_list | tr ' ' '\n' | xargs -P 4 -I{} bash -c 'IFS=: read g s t <<< "{}"; OMP_NUM_THREADS=1 '$P' x1_seed.py '$S'/x5/recs.pkl $g $s '$S'/x5/x1 $t >> '$S'/x5/x1.log 2>&1'
echo X1 done >> $S/x5/x1.log

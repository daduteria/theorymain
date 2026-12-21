#!/usr/bin/env bash
# 6차 Track 6A: 동결 A-67(5차) 재생성 절차. 공개 원자료를 내려받아 recs.pkl → build5.pkl → 확증 재현 실행까지 다시 만들고
# 동결 해시와 비교한다. 결과는 "재현 실행"이다. 새 확증이 아니다(5차 CONFIRM_RAN.lock과 무관한 새 출력 폴더를 쓴다).
# 사용: bash regenerate_A67.sh <작업 폴더(저장소 밖)> [<파이썬>]
#   파이썬은 requirements_lock.txt와 같은 판(파이썬 3.13)이어야 한다. 없으면 아래 venv 단계가 만든다.
set -euo pipefail
W=${1:?작업 폴더}
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../../.." && pwd)
mkdir -p "$W"
PY=${2:-}
if [ -z "$PY" ]; then
  python3 -m venv "$W/venv"
  "$W/venv/bin/pip" install -q -r "$HERE/requirements_lock.txt"
  PY="$W/venv/bin/python"
fi
SD="$W/nmrshiftdb2withsignals.sd"
SD_SHA=0e86688360e23c88ccf0eb82a1251315fa57ec6f5b376dc8886f3311793a0afe
if [ ! -f "$SD" ]; then
  curl -L --retry 4 -o "$SD" "https://sourceforge.net/projects/nmrshiftdb2/files/data/nmrshiftdb2withsignals.sd/download"
fi
echo "$SD_SHA  $SD" | sha256sum -c -        # 원자료가 바뀌었으면 여기서 멈춘다
cd "$REPO/experiments/nmr_pilot5"
t0=$(date +%s)
"$PY" -c "import sys;sys.path[:0]=['.','../nmr_pilot4','../nmr_pilot3'];from xcommon5 import load_recs;print(len(load_recs('$SD','$W/recs.pkl')))"
t1=$(date +%s)
"$PY" build5.py "$W/recs.pkl" "$W/build5.pkl" 20261221
t2=$(date +%s)
"$PY" confirm/run_confirm.py "$W/build5.pkl" "$W/recs.pkl" "$W/confirm_out" "$W/confirm_summary_repro.json"
t3=$(date +%s)
echo "초: recs $((t1-t0)) build $((t2-t1)) confirm $((t3-t2))"
cat > "$W/expected.sha256" <<EOF
d62e8594d71843466faa19a4045ac74b5f4b7a5e252cd9dd570df202acad9fba  $W/recs.pkl
ba50d9d5f77f80d57846bfd5b0eea0d88917bf7b757b1398a8500ce0c3be2ce1  $W/build5.pkl
12785b799069d7548a7840ab2d2f18fa9082a3c841dad02fbb2a49c18ce52014  $W/confirm_out/confirm_compounds.json
EOF
sha256sum -c "$W/expected.sha256"
# 요약 JSON은 경로 문자열이 들어갈 수 있어 해시 대신 내용(전 필드)을 비교한다
"$PY" "$HERE/compare_summary.py" "$W/confirm_summary_repro.json" "$REPO/experiments/nmr_pilot5/confirm/results/confirm_summary.json"

#!/usr/bin/env node
// 동결한 외부 스냅샷의 단계(steps)만으로 방향 그래프를 만들고 도달 가능성을 센다.
//
//   node tools/reach.mjs <스냅샷> <출발 D번호> <도착 D번호>
//
// 이것은 실행기다 (MOD-09 / SCH-0113). 출력에 판결 칸은 없다 —
// verdict·pass 같은 낱말을 내보내지 않는다. 판결은 prereg.judge 만 내린다.
// 시각·난수를 쓰지 않으므로 같은 입력이면 같은 출력이다.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const senseOf = (b) => String(b ?? '').split('|')[0];

export function reach(snap, from, to) {
  const steps = snap.steps || {};
  // 간선: 어떤 단계의 입력 정의항 → 그 단계의 출력 정의항
  const edges = new Map();
  const addEdge = (a, b) => { if (!a || !b || a === b) return; (edges.get(a) ?? edges.set(a, new Set()).get(a)).add(b); };
  for (const st of Object.values(steps)) {
    const ins = [...(st.inputs || []), ...(st.regulators || [])].map((x) => senseOf(x.b));
    const outs = (st.outputs || []).map((x) => senseOf(x.b));
    for (const a of ins) for (const b of outs) addEdge(a, b);
  }
  // 너비 우선 — 최단 경로 길이까지 센다
  const dist = new Map([[from, 0]]);
  const q = [from];
  while (q.length) {
    const n = q.shift();
    for (const m of edges.get(n) || []) if (!dist.has(m)) { dist.set(m, dist.get(n) + 1); q.push(m); }
  }
  const nodes = new Set([...edges.keys(), ...[...edges.values()].flatMap((s) => [...s])]);
  return {
    from, to,
    path_exists: dist.has(to) ? 1 : 0,
    path_length: dist.has(to) ? dist.get(to) : -1,
    reachable_nodes: dist.size,
    graph_nodes: nodes.size,
    graph_edges: [...edges.values()].reduce((a, s) => a + s.size, 0),
    steps_used: Object.keys(steps).length,
  };
}

const direct = process.argv[1] && path.resolve(process.argv[1]).endsWith('reach.mjs');
if (direct) {
  const [file, from, to] = process.argv.slice(2);
  if (!file || !from || !to) { console.error('사용법: node tools/reach.mjs <스냅샷> <출발> <도착>'); process.exit(2); }
  const raw = fs.readFileSync(file, 'utf8');
  const snap = JSON.parse(raw);
  console.log(JSON.stringify({
    engine: 'tools/reach.mjs@1',
    input_sha256: sha256(raw.replace(/\n$/, '')),
    output: reach(snap, from, to),
  }, null, 1));
}

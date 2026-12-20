#!/usr/bin/env node
// 판정·영향 보고서 샘플 만들기 (WP4 완료 조건: 각각 한 장 커밋).
//   node engine/samples/make_samples.mjs          docs/generated/samples/ 에 쓴다
//   node engine/samples/make_samples.mjs --check  다시 만들어 커밋된 것과 바이트가 같은지 본다 (결정론)
// 씨앗 원장을 임시로 복사해 사건 파일을 apply 한 뒤 보고서를 낸다. 실제 원장은 건드리지 않는다. 모든 수치는 합성이다.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'docs/generated/samples');
const CHECK = process.argv.includes('--check');
const JOBS = [
  ['enzyme', [['report', 'CLM-9002', 'JUDGMENT-enzyme-CLM-9002.md']]],
  ['lot-recall', [['impact', 'last', 'IMPACT-lot-recall-last.md'], ['report', 'CLM-9001', 'JUDGMENT-lot-recall-CLM-9001.md']]],
];
const bad = [];
for (const [name, outs] of JOBS) {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'k0-sample-'));
  try {
    fs.cpSync(path.join(ROOT, 'data/ledger'), path.join(w, 'data/ledger'), { recursive: true });
    const env = { ...process.env, AITIA_LEDGER_ROOT: w };
    delete env.BIODB_ROOT; delete env.NMRSHIFTDB_ROOT;
    const led = path.join(ROOT, 'engine/ledger.mjs');
    execFileSync('node', [led, 'apply', path.join(ROOT, 'engine/samples', `${name}.ops.json`)], { env, stdio: 'pipe' });
    for (const [cmd, arg, file] of outs) {
      const tmp = path.join(w, file);
      execFileSync('node', [led, cmd, arg, '--synthetic', '--out', tmp], { env, stdio: 'pipe' });
      const text = fs.readFileSync(tmp, 'utf8');
      const dest = path.join(OUT, file);
      if (CHECK) { if (!fs.existsSync(dest) || fs.readFileSync(dest, 'utf8') !== text) bad.push(file); }
      else { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(dest, text); console.log(`썼다: docs/generated/samples/${file}`); }
    }
  } finally { fs.rmSync(w, { recursive: true, force: true }); }
}
if (CHECK) { for (const f of bad) console.log(`✗ 샘플이 다시 만든 것과 다르다: ${f}`); console.log(bad.length ? '샘플 불일치' : '샘플 일치'); process.exit(bad.length ? 1 : 0); }

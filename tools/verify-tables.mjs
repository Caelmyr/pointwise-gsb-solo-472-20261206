// Run the handover verifier over the two genuine Survey CSVs downloaded from
// the real app, plus two deliberately altered tables used to prove rejection:
//   - counterfeit-opposite-entry.csv : genuine WEST walk rows with entry relabeled east
//   - counterfeit-heading-tampered.csv: genuine WEST rows with station-1 heading flipped
// Writes handover/verify/verification-report.json and handover-verification.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyCsv, toMarkdown } from '../src/handover.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const svDir = resolve(root, 'handover/survey');
const vDir = resolve(root, 'handover/verify');

const westPath = resolve(svDir, 'survey-west-station1.csv');
const eastPath = resolve(svDir, 'survey-east-station1.csv');
const westCsv = readFileSync(westPath, 'utf8');
const eastCsv = readFileSync(eastPath, 'utf8');
const laneCompletePath = resolve(root, 'handover/run-lane-2x019-west/lane-2x0.19-west-complete.csv');
const laneCompleteCsv = readFileSync(laneCompletePath, 'utf8');

// --- Counterfeit 1: opposite-direction label on the real west walk ----------
function relabelEntry(csv, newEntry) {
  return csv.split(/\r?\n/).map((line, i) => {
    if (i === 0 || !line.trim()) return line;
    const cells = line.split(',');
    cells[1] = newEntry;
    return cells.join(',');
  }).join('\n');
}
const oppositeCsv = relabelEntry(westCsv, 'east');
writeFileSync(resolve(vDir, 'counterfeit-opposite-entry.csv'), oppositeCsv);

// --- Counterfeit 2: orientation (heading) altered at the first real station --
function tamperHeading(csv, station, newHeading) {
  return csv.split(/\r?\n/).map((line, i) => {
    if (i === 0 || !line.trim()) return line;
    const cells = line.split(',');
    if (Number(cells[2]) === station) cells[6] = newHeading; // heading is column 7 (index 6)
    return cells.join(',');
  }).join('\n');
}
const headingTamperedCsv = tamperHeading(westCsv, 1, '-0.180000000');
writeFileSync(resolve(vDir, 'counterfeit-heading-tampered.csv'), headingTamperedCsv);

const docs = [
  { id: 'ORIG-WEST', title: '原件一：Survey 西端实走一站（app 下载）', text: westCsv, file: 'survey/survey-west-station1.csv', expect: { verdict: 'verified-partial', inferredEnd: 'west', complete: false, st1Curvature: 0.18 } },
  { id: 'ORIG-EAST', title: '原件二：Survey 东端实走一站（app 下载）', text: eastCsv, file: 'survey/survey-east-station1.csv', expect: { verdict: 'verified-partial', inferredEnd: 'east', complete: false, st1Curvature: -0.08 } },
  { id: 'BAD-OPPOSITE', title: '反例 A：相反方向表（真西走数据，entry 改标 east）', text: oppositeCsv, file: 'verify/counterfeit-opposite-entry.csv', expect: { verdict: 'rejected', needField: 'curvature', needStation: 1, recorded: 0.18, expected: -0.08 } },
  { id: 'BAD-HEADING', title: '反例 B：改过朝向的表（station 1 heading 改号）', text: headingTamperedCsv, file: 'verify/counterfeit-heading-tampered.csv', expect: { verdict: 'rejected', needField: 'heading', needStation: 1 } },
  { id: 'ORIG-LANE-COMPLETE', title: '原件三：选定路线 lane 2/.19 西端真完成四段（app 下载 CSV）', text: laneCompleteCsv, file: 'run-lane-2x019-west/lane-2x0.19-west-complete.csv', expect: { verdict: 'verified-complete', inferredEnd: 'west', inferredLength: 2, inferredPeak: 0.19, complete: true } },
];

const results = [];
const md = [];
md.push('# 交接读件核验报告（实站位置 / 朝向 / 曲率核方向）');
md.push('');
md.push('核验器：`src/handover.mjs` → 用原台 `src/geometry.mjs` 真积分重建 Survey 轨，对每行按 (x, y, heading, curvature) 同时核 west/east 两种有向走法，');
md.push('**不采信文件名或 CSV 的 entry 列**；CSV 为 9 位小数，匹配容差 2e-6。');
md.push('');

let failures = 0;
for (const doc of docs) {
  const r = verifyCsv(doc.text);
  results.push({ id: doc.id, title: doc.title, source: doc.file, result: r });
  md.push(toMarkdown(r, doc.title));
  md.push('');
  md.push('```');
  md.push(r.reportLines.join('\n'));
  md.push('```');
  md.push('');

  // Assertions against the task's required outcomes.
  const e = doc.expect;
  const checks = [];
  checks.push(['verdict', r.verdict === e.verdict, `${r.verdict} !== ${e.verdict}`]);
  if (e.inferredEnd) checks.push(['inferredEnd', r.inferred?.end === e.inferredEnd, `${r.inferred?.end} !== ${e.inferredEnd}`]);
  if (e.inferredLength !== undefined) checks.push(['inferredLength', r.inferred?.length === e.inferredLength, `${r.inferred?.length} !== ${e.inferredLength}`]);
  if (e.inferredPeak !== undefined) checks.push(['inferredPeak', r.inferred?.peak === e.inferredPeak, `${r.inferred?.peak} !== ${e.inferredPeak}`]);
  if (e.complete !== undefined) checks.push(['completeness', r.completeness?.complete === e.complete, `complete=${r.completeness?.complete}`]);
  if (e.st1Curvature !== undefined) {
    const st1 = r.rows.find(x => x.station === 1);
    checks.push(['st1 curvature', Math.abs(st1.curvature - e.st1Curvature) < 1e-9, `${st1.curvature} !== ${e.st1Curvature}`]);
  }
  if (e.needField) {
    const hit = r.mismatches.some(m => m.station === e.needStation && m.field === e.needField);
    checks.push([`mismatch station ${e.needStation} ${e.needField}`, hit, 'required rejection item missing']);
  }
  if (e.recorded !== undefined) {
    const m = r.mismatches.find(m => m.station === e.needStation && m.field === e.needField);
    checks.push(['recorded +.18', m && Math.abs(m.recorded - e.recorded) < 1e-9, `recorded=${m?.recorded}`]);
    checks.push(['expected -.08', m && Math.abs(m.expected - e.expected) < 1e-9, `expected=${m?.expected}`]);
  }
  for (const [name, ok, detail] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${doc.id} :: ${name}${ok ? '' : `  (${detail})`}`);
    if (!ok) failures++;
  }
}

// Also prove the partial-only record still distinguishes direction and the
// unfinished state: both genuine tables contain exactly station 0 and 1.
for (const id of ['ORIG-WEST', 'ORIG-EAST']) {
  const r = results.find(x => x.id === id).result;
  const okRows = r.rowCount === 2 && r.completeness.stationsReached === 1 && !r.completeness.complete;
  console.log(`${okRows ? 'PASS' : 'FAIL'}  ${id} :: only first real station present yet direction=${r.inferred.end} and unfinished`);
  if (!okRows) failures++;
}

writeFileSync(resolve(vDir, 'verification-report.json'), JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2) + '\n');
writeFileSync(resolve(vDir, 'handover-verification.md'), md.join('\n') + '\n');

if (failures) {
  console.error(`\n${failures} verification assertion(s) failed`);
  process.exit(1);
}
console.log('\nAll handover verification checks passed.');

// Independent receiving-station speed cards for the correctly completed
// lane(segment=2, peak=.19, end=west) directed original track.
// Writes card JSONs, evaluation JSONs and a Markdown verdict sheet.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stockOf } from '../src/stock.mjs';
import { makeTrack } from '../src/geometry.mjs';
import { evaluateCard, emptyReading, summarize } from '../src/receiver.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'handover/receiver');
mkdirSync(outDir, { recursive: true });

const controls = { name: 'lane', length: 2, peak: 0.19, end: 'west' };
const track = makeTrack(stockOf(controls));
const trackEvidence = 'handover/run-lane-2x019-west/lane-2x0.19-west-complete.run.json + lane-2x0.19-west-complete.csv';

const cards = [
  {
    cardId: 'RX-472-A0',
    station: 'Easement Yard 接收站（独立速度卡·实卡一）',
    track: controls,
    trackEvidence,
    v0: 1.5, a: 0, limit: 0.5,
    issuedFor: '各段长 2、峰曲率 .19 的真完成件（西端入口，四段走完）',
    note: '整段恒定纵向加速度 a=0；变化上限 .5。',
  },
  {
    cardId: 'RX-472-AP08',
    station: 'Easement Yard 接收站（独立速度卡·实卡二）',
    track: controls,
    trackEvidence,
    v0: 1.5, a: 0.08, limit: 0.5,
    issuedFor: '同一份已正确走完的有向原轨',
    note: '整段恒定纵向加速度 a=+0.08；变化上限 .5。',
  },
];

const reports = [];
for (const card of cards) {
  writeFileSync(resolve(outDir, `${card.cardId}.card.json`), JSON.stringify(card, null, 2) + '\n');
  const result = evaluateCard(track, card);
  const report = { ...result, summary: summarize(result), sourceCard: card.cardId };
  writeFileSync(resolve(outDir, `${card.cardId}.report.json`), JSON.stringify(report, null, 2) + '\n');
  reports.push(report);
  console.log('='.repeat(72));
  console.log(report.summary);
  console.log('speed:', JSON.stringify(report.speed));
  for (const seg of report.segments) {
    const p = seg.peak;
    console.log(`  seg${seg.segment} s[${seg.startS},${seg.endS}] kappa'=${seg.curvatureRate.toFixed(6)} ` +
      `peak|f|=${p.abs.toFixed(6)} at s=${p.s.toFixed(6)} u=${p.u.toFixed(6)} loc=${p.location} f=${p.f.toFixed(6)}`);
  }
  console.log('  seam sides:');
  for (const q of report.seams) {
    console.log(`    s=${q.s.toFixed(2)} ${q.side.padEnd(5)} seg${q.segment} kappa'=${q.curvatureRate.toFixed(6)} |f|=${q.abs.toFixed(6)} f=${q.f.toFixed(6)}`);
  }
  console.log('  TIGHTEST:', JSON.stringify(report.tightest, null, 0));
  console.log('  verdict:', report.verdictText, report.violations);
}

writeFileSync(resolve(outDir, 'empty-reading.json'), JSON.stringify(emptyReading(), null, 2) + '\n');

// Markdown summary sheet.
const md = [];
md.push('# 接收站独立速度卡核验（同一有向原轨：lane 2 / .19 / west，真完成四段）');
md.push('');
md.push(`原轨：段长 2 × 4 段，曲率标 [0, .19, 0, −.19, 0]，真弧总长 ${track.total}；证据见 \`${trackEvidence}\`。`);
md.push('');
md.push('速度律：v(s)² = v0² + 2as；接收头信号：f(s) = d(v²κ)/dt = 2vaκ + v³κ′；每段连续找 |f| 绝对峰，接缝两侧各用本段 κ′；峰等于上限仍收（≤）。');
md.push('');
for (const r of reports) {
  md.push(`## 卡片 ${r.card.cardId}（v0=${r.card.v0}, a=${r.card.a}, 上限=${r.card.limit}）→ **${r.verdictText}**`);
  md.push('');
  md.push(`- 速度定义/正速：${r.speed.ok ? '通过' : '不通过'}；v(0)=${r.speed.vStart.toFixed(6)}，v(8)=${r.speed.vEnd.toFixed(6)}，R_min=${r.speed.rMin.toFixed(6)}`);
  md.push(`- 全程最大 |f| = **${r.maxAbs.toFixed(6)}**（上限 ${r.limit}，${r.withinLimit ? '未超' : '超过'}）`);
  const t = r.tightest;
  md.push(`- **实际最紧：第 ${t.segment} 段（里程区间 [${t.range[0]}, ${t.range[1]}]），里程 s=${t.s.toFixed(6)}，位置类型 ${t.location}；${t.seamSide}；实值 |f|=${t.abs.toFixed(6)}（有号 f=${t.f.toFixed(6)}，v=${t.v.toFixed(6)}，κ=${t.kappa.toFixed(6)}，κ′=${t.kappaPrime.toFixed(6)}）**`);
  md.push('');
  md.push('| 段 | 里程范围 | 本段 κ′ | 段内峰 \\|f\\| | 峰里程 s | 峰位置 |');
  md.push('| --- | --- | --- | --- | --- | --- |');
  for (const seg of r.segments) {
    const p = seg.peak;
    md.push(`| ${seg.segment} | [${seg.startS}, ${seg.endS}] | ${seg.curvatureRate.toFixed(4)} | ${p.abs.toFixed(6)} | ${p.s.toFixed(4)} | ${p.location} |`);
  }
  md.push('');
  md.push('接缝两侧逐项：');
  md.push('');
  md.push('| 接缝里程 | 侧 | 所属段 | 该侧 κ′ | f | \\|f\\| |');
  md.push('| --- | --- | --- | --- | --- | --- |');
  for (const q of r.seams) {
    md.push(`| ${q.s.toFixed(2)} | ${q.side === 'left' ? '左（趋近）' : '右（离开）'} | 第${q.segment}段 | ${q.curvatureRate.toFixed(4)} | ${q.f.toFixed(6)} | ${q.abs.toFixed(6)} |`);
  }
  md.push('');
  if (r.violations.length) md.push(`退件理由：${r.violations.join('；')}`);
  else md.push('结论：速度全程有定义且为正，各段连续峰及接缝两侧均不超过上限（含等号），**接收**。');
  md.push('');
}
md.push('## 换空读数');
md.push('');
md.push('未交卡 / 点击“换空”后，接收读数只显示 **待补**（见 `empty-reading.json` 与 `receiver.html` 初始态），不携带、不沿用前一张卡的接收/退件判定。');
md.push('');
writeFileSync(resolve(outDir, 'receiver-summary.md'), md.join('\n') + '\n');

// Machine-readable expected verdict cross-check for the task's acceptance claim.
const [a0, ap08] = reports;
if (!(a0.accepted && !ap08.accepted)) {
  console.error('FATAL: expected card A0 accepted and card AP08 rejected');
  process.exit(1);
}
console.log('\nCross-check OK: A0 ->', a0.verdictText, '; AP08 ->', ap08.verdictText);

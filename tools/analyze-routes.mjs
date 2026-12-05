// Compare every legal lane-change fixture (3 segment lengths x 7 curvature
// grades = 21) with the ORIGINAL workbench integration (src/geometry.mjs).
// Writes handover/route/route-comparison.json and route-comparison.md.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { choices, gate, stockOf } from '../src/stock.mjs';
import { makeTrack } from '../src/geometry.mjs';
import { readRun, setOut } from '../src/travel.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'handover/route');
mkdirSync(outDir, { recursive: true });
const yes = b => (b ? '✓' : '✗');

const rows = [];
for (const length of choices.lengths) {
  for (const peak of choices.peaks) {
    const controls = { name: 'lane', length, peak, end: 'west' };
    const stock = stockOf(controls);
    const track = makeTrack(stock);
    const reading = readRun(setOut(controls)); // ready geometry, station 0
    const offset = track.end.y;
    const endHeading = track.end.heading;
    const maxHeading = track.maxHeading;
    const maxSlope = track.maxSlope;
    const offsetOk = offset >= gate.lowOffset - 1e-12 && offset <= gate.highOffset + 1e-12;
    const headingReturnOk = Math.abs(endHeading) < 1e-10;
    const headingLimitOk = maxHeading <= gate.maxHeading + 1e-12;
    const rateOk = maxSlope <= gate.maxSlope + 1e-12;
    const feasible = offsetOk && headingReturnOk && headingLimitOk && rateOk;
    rows.push({
      length, peak, segments: 4,
      arc: Number(track.total.toFixed(12)),
      endX: Number(track.end.x.toFixed(9)),
      offset: Number(offset.toFixed(9)),
      endHeading: Number(endHeading.toFixed(12)),
      maxHeading: Number(maxHeading.toFixed(9)),
      maxCurvatureRate: Number(maxSlope.toFixed(9)),
      slopePerSegment: track.pieces.map(p => Number(p.slope.toFixed(9))),
      checks: { offsetOk, headingReturnOk, headingLimitOk, rateOk },
      feasible,
      rejectReasons: [
        !offsetOk && `出口横移 ${offset.toFixed(5)} 不在 [1.45,1.62]`,
        !headingReturnOk && `东端朝向未回进场方向 (${endHeading.toExponential(2)})`,
        !headingLimitOk && `全程最大航向 ${maxHeading.toFixed(5)} > .42`,
        !rateOk && `最大曲率变化率 ${maxSlope.toFixed(5)} > .10`,
      ].filter(Boolean),
      panelStatus: reading.status,
      selectable: reading.selectable,
    });
  }
}

// Pareto on the two needs axes: arc length (less better) and max curvature
// change rate / steering change (less better).
const feasibleRows = rows.filter(r => r.feasible);
for (const r of feasibleRows) {
  r.dominatedBy = feasibleRows.filter(o =>
    (o.arc <= r.arc + 1e-12 && o.maxCurvatureRate <= r.maxCurvatureRate + 1e-12) &&
    (o.arc < r.arc - 1e-12 || o.maxCurvatureRate < r.maxCurvatureRate - 1e-12))
    .map(o => `${o.length}/${o.peak}`);
  r.paretoFront = r.dominatedBy.length === 0;
}

const byArc = [...feasibleRows].sort((a, b) => a.arc - b.arc || a.maxCurvatureRate - b.maxCurvatureRate || a.peak - b.peak);
const byRate = [...feasibleRows].sort((a, b) => a.maxCurvatureRate - b.maxCurvatureRate || a.arc - b.arc || a.peak - b.peak);
const arcChoice = byArc[0];
const rateChoice = byRate[0];

const payload = {
  generatedAt: new Date().toISOString(),
  gate,
  integration: 'src/geometry.mjs Gauss-Legendre 4-node x2 per half interval (same as running app)',
  axis: { arc: '四段真弧总长 = 4 × 段长', steeringChange: '全程 max|dκ/ds| = max|段线性曲率斜率|（原台 Peak curvature rate 读数）' },
  all: rows,
  feasible: feasibleRows,
  paretoFront: feasibleRows.filter(r => r.paretoFront),
  recommendations: {
    leastArc: arcChoice ? { fixture: `${arcChoice.length} 段长 / 峰曲率 ${arcChoice.peak}`, ...pick(arcChoice) } : null,
    leastSteering: rateChoice ? { fixture: `${rateChoice.length} 段长 / 峰曲率 ${rateChoice.peak}`, ...pick(rateChoice) } : null,
  },
};
function pick(r) {
  return { length: r.length, peak: r.peak, arc: r.arc, offset: r.offset,
    maxHeading: r.maxHeading, maxCurvatureRate: r.maxCurvatureRate,
    dominatedBy: r.dominatedBy, paretoFront: r.paretoFront };
}

writeFileSync(resolve(outDir, 'route-comparison.json'), JSON.stringify(payload, null, 2) + '\n');

const md = [];
md.push('# 换线路线：原台 21 档真实积分比较');
md.push('');
md.push(`约束（西端入口，东端回进场朝向）：出口横移 y ∈ [${gate.lowOffset}, ${gate.highOffset}]（含边界）；|航向| ≤ ${gate.maxHeading}；max|κ′| ≤ ${gate.maxSlope}；东端 heading ≈ 0。`);
md.push('');
md.push('曲率档只用原台：段长 ∈ {2,3,4}，峰曲率 ∈ {.05,.08,.09,.18,.19,.20,.21}；每路四段，曲率标 [0, p, 0, −p, 0] 线性插值，沿真弧积分（与网页同一 `src/geometry.mjs`）。');
md.push('');
md.push('## 全部 21 档');
md.push('');
md.push('| 段长 | 峰曲率 | 弧长 | 出口横移 y | 最大航向 | max\\|κ′\\| | 横移闸 | 航向闸 | 变化率闸 | 可装 | 不符原因 |');
md.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of rows) {
  md.push(`| ${r.length} | ${r.peak} | ${r.arc.toFixed(2)} | ${r.offset.toFixed(6)} | ${r.maxHeading.toFixed(6)} | ${r.maxCurvatureRate.toFixed(6)} | ${yes(r.checks.offsetOk)} | ${yes(r.checks.headingLimitOk)} | ${yes(r.checks.rateOk)} | **${r.feasible ? '是' : '否'}** | ${r.rejectReasons.join('；') || '—'} |`);
}
md.push('');
md.push('## 可实际装的路与 Pareto 取舍（轴：弧长、max|κ′|，均越小越好）');
md.push('');
md.push('| 路线 段长/峰 | 弧长 | 出口横移 | 最大航向 | max\\|κ′\\| | 被谁压住 | Pareto 前沿 |');
md.push('| --- | --- | --- | --- | --- | --- | --- |');
for (const r of feasibleRows) {
  md.push(`| ${r.length}/${r.peak} | ${r.arc.toFixed(2)} | ${r.offset.toFixed(6)} | ${r.maxHeading.toFixed(6)} | ${r.maxCurvatureRate.toFixed(6)} | ${r.dominatedBy.join(', ') || '—'} | ${r.paretoFront ? '是' : '否（不推荐）'} |`);
}
md.push('');
md.push('## 两个需求各一个用得上的选择');
md.push('');
md.push(`1. **少占弧长 → 段长 ${arcChoice.length} / 峰曲率 ${arcChoice.peak}**：四段真弧 ${arcChoice.arc.toFixed(2)}（最短档），出口横移 ${arcChoice.offset.toFixed(6)} ∈ [1.45,1.62]，全程最大航向 ${arcChoice.maxHeading.toFixed(6)} ≤ .42，最大曲率变化率 ${arcChoice.maxCurvatureRate.toFixed(6)} ≤ .10，东端朝向回零。`);
md.push(`2. **少要转向变化 → 段长 ${rateChoice.length} / 峰曲率 ${rateChoice.peak}**：max|κ′|=${rateChoice.maxCurvatureRate.toFixed(6)}（全场最低），弧长 ${rateChoice.arc.toFixed(2)}，出口横移 ${rateChoice.offset.toFixed(6)} ∈ 闸内，最大航向 ${rateChoice.maxHeading.toFixed(6)}。`);
md.push('');
md.push('两条分别位于 Pareto 前沿两端，互不压住；其余可行档若两项同时被另一档压住则不推荐（见上表“被谁压住”）。');
md.push('');
writeFileSync(resolve(outDir, 'route-comparison.md'), md.join('\n') + '\n');

console.log('Feasible fixtures:');
for (const r of feasibleRows) console.log(`  ${r.length}/${r.peak}: arc=${r.arc} y=${r.offset.toFixed(9)} maxH=${r.maxHeading} maxSlope=${r.maxCurvatureRate} dominated=[${r.dominatedBy}] front=${r.paretoFront}`);
console.log('Least arc choice:', arcChoice.length, arcChoice.peak);
console.log('Least steering choice:', rateChoice.length, rateChoice.peak);

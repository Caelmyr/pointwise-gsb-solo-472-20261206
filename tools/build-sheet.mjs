// Assemble the handover test-run sheet (/workspace/sheet.html) from the real
// computed artifacts produced by the analyses and the Playwright app drive.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStationCsv } from '../src/handover.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HO = resolve(root, 'handover');
const readJson = p => JSON.parse(readFileSync(resolve(root, p), 'utf8'));
const md5 = p => createHash('md5').update(readFileSync(resolve(root, p))).digest('hex');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f = (v, n = 6) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(n) : esc(v));

const route = readJson('handover/route/route-comparison.json');
const verify = readJson('handover/verify/verification-report.json');
const cardA0 = readJson('handover/receiver/RX-472-A0.report.json');
const cardAP08 = readJson('handover/receiver/RX-472-AP08.report.json');
const completeCsv = readFileSync(resolve(HO, 'run-lane-2x019-west/lane-2x0.19-west-complete.csv'), 'utf8');
const completeRows = parseStationCsv(completeCsv).rows;
const partialRun = readJson('handover/run-lane-2x019-west/lane-2x0.19-west-at-2-segments.run.json');
const completeRun = readJson('handover/run-lane-2x019-west/lane-2x0.19-west-complete.run.json');
const surveyWestCsv = readFileSync(resolve(HO, 'survey/survey-west-station1.csv'), 'utf8');
const surveyEastCsv = readFileSync(resolve(HO, 'survey/survey-east-station1.csv'), 'utf8');
const wRows = parseStationCsv(surveyWestCsv).rows;
const eRows = parseStationCsv(surveyEastCsv).rows;
const pngWestMd5 = md5('handover/survey/survey-west-station1.png');
const pngEastMd5 = md5('handover/survey/survey-east-station1.png');

const vDoc = id => verify.results.find(d => d.id === id).result;
const westV = vDoc('ORIG-WEST');
const eastV = vDoc('ORIG-EAST');
const oppV = vDoc('BAD-OPPOSITE');
const headV = vDoc('BAD-HEADING');

const tag = (ok, text) => `<span class="tag ${ok ? 'ok' : 'no'}">${esc(text)}</span>`;

// ---- Section: survey direction -------------------------------------------
function surveyRowTable(rows) {
  return `<table class="data"><thead><tr><th>station</th><th>s</th><th>x</th><th>y</th><th>heading</th><th>curvature</th></tr></thead><tbody>
  ${rows.map(r => `<tr><td>${r.station}</td><td>${f(r.s, 3)}</td><td>${f(r.x, 6)}</td><td>${f(r.y, 6)}</td><td>${f(r.heading, 6)}</td><td>${f(r.curvature, 6)}</td></tr>`).join('\n')}
  </tbody></table>`;
}
function mismatchTable(r) {
  if (!r.mismatches.length) return '<p class="muted">无不符项。</p>';
  return `<table class="data"><thead><tr><th>站</th><th>项</th><th>表内记录</th><th>原台重算</th><th>差</th><th>说明</th></tr></thead><tbody>
  ${r.mismatches.map(m => `<tr><td>${m.station}</td><td>${esc(m.field)}</td><td>${m.recorded === null ? '—' : f(m.recorded, 6)}</td><td>${m.expected === null ? '—' : f(m.expected, 6)}</td><td>${m.diff === null ? '—' : f(m.diff, 6)}</td><td style="text-align:left">${esc(m.note ?? '')}</td></tr>`).join('\n')}
  </tbody></table>`;
}

// ---- Section: route tables -----------------------------------------------
const routeAllRows = route.all.map(r => `<tr>
  <td>${r.length}</td><td>${r.peak}</td><td>${f(r.arc, 0)}</td><td>${f(r.offset, 6)}</td><td>${f(r.maxHeading, 6)}</td><td>${f(r.maxCurvatureRate, 6)}</td>
  <td>${r.checks.offsetOk ? '✓' : '✗'}</td><td>${r.checks.headingLimitOk ? '✓' : '✗'}</td><td>${r.checks.rateOk ? '✓' : '✗'}</td>
  <td>${r.feasible ? tag(true, '可装') : tag(false, '不可装')}</td><td style="text-align:left">${esc(r.rejectReasons.join('；') || '—')}</td></tr>`).join('\n');

const feasibleRows = route.feasible.map(r => `<tr>
  <td>${r.length}/${r.peak}</td><td>${f(r.arc, 0)}</td><td>${f(r.offset, 6)}</td><td>${f(r.maxHeading, 6)}</td><td>${f(r.maxCurvatureRate, 6)}</td>
  <td>${r.dominatedBy.length ? esc(r.dominatedBy.join(', ')) : '—'}</td>
  <td>${r.paretoFront ? tag(true, 'Pareto 前沿') : tag(false, '被压住·不推荐')}</td></tr>`).join('\n');

const arcCh = route.recommendations.leastArc;
const steerCh = route.recommendations.leastSteering;

// ---- Section: walk timeline ----------------------------------------------
const walkRows = completeRows.map(r => `<tr><td>${r.station}</td><td>${f(r.s, 2)}</td><td>${f(r.x, 4)}</td><td>${f(r.y, 4)}</td><td>${f(r.heading, 5)}</td><td>${f(r.curvature, 5)}</td><td>${r.incoming_slope === null || r.incoming_slope === undefined ? '—' : f(r.incoming_slope, 5)}</td><td>${r.outgoing_slope === null || r.outgoing_slope === undefined ? '—' : f(r.outgoing_slope, 5)}</td></tr>`).join('\n');

// ---- Section: receiver ----------------------------------------------------
function segPeakTable(r) {
  return `<table class="data"><thead><tr><th>段</th><th>里程区间</th><th>κ′</th><th>段内连续峰 |f|</th><th>峰里程 s</th><th>位置</th></tr></thead><tbody>
  ${r.segments.map(s => { const p = s.peak; return `<tr><td>第${s.segment}段</td><td>[${f(s.startS, 0)}, ${f(s.endS, 0)}]</td><td>${f(s.curvatureRate, 4)}</td><td><strong>${f(p.abs)}</strong></td><td>${f(p.s, 4)}</td><td>${p.location === 'interior' ? '段内' : p.location === 'segment-start' ? '段首' : '段末'}</td></tr>`; }).join('\n')}
  </tbody></table>`;
}
function seamDetails(r) {
  const rows = r.seams.map(q => `<tr><td>${f(q.s, 2)}</td><td>${q.side === 'left' ? '左（趋近）' : '右（离开）'}</td><td>第${q.segment}段</td><td>${f(q.curvatureRate, 4)}</td><td>${f(q.f)}</td><td><strong>${f(q.abs)}</strong></td></tr>`).join('\n');
  return `<details><summary>接缝两侧逐项（${r.seams.length} 个侧别）</summary><table class="data"><thead><tr><th>接缝 s</th><th>侧</th><th>段</th><th>κ′</th><th>有号 f</th><th>|f|</th></tr></thead><tbody>${rows}</tbody></table></details>`;
}
function cardBlock(r, cardFile, reportFile) {
  const t = r.tightest;
  return `<article class="cardblock" style="margin-bottom:14px">
    <div class="bar" style="justify-content:space-between"><h3 style="margin:0">${esc(r.card.cardId)}（v0=${r.card.v0}，a=${r.card.a}，上限 ${r.card.limit}）</h3>${tag(r.accepted, r.verdictText)}</div>
    <p class="muted">${esc(r.card.note ?? '')} 原件：<a href="${cardFile}">卡片 JSON</a> · <a href="${reportFile}">完整核验 JSON</a></p>
    <div class="callout ${r.accepted ? 'good' : 'bad'}"><strong>${r.verdictText}：</strong>${esc(r.summary)}</div>
    <p><strong>实际最紧段/里程/接缝侧/实值：</strong>第 ${t.segment} 段（区间 [${f(t.range[0], 0)}, ${f(t.range[1], 0)}]），s = <strong>${f(t.s)}</strong>（${t.location}）；${esc(t.seamSide)}。
    |f| = <strong>${f(t.abs)}</strong>（f=${f(t.f)}，v=${f(t.v)}，κ=${f(t.kappa)}，κ′=${f(t.kappaPrime)}）。</p>
    ${segPeakTable(r)}
    ${seamDetails(r)}
  </article>`;
}

const manifest = [
  ['handover/survey/survey-west-station1.png', '西端实走一站导出的 Survey PNG（与东端那张 md5 相同：纸面图一模一样）'],
  ['handover/survey/survey-east-station1.png', '东端实走一站导出的 Survey PNG'],
  ['handover/survey/survey-west-station1.csv', '西端真走 Station CSV（station 0/1，含 +.18 首站曲率）'],
  ['handover/survey/survey-east-station1.csv', '东端真走 Station CSV（station 0/1，含 −.08 首站曲率）'],
  ['handover/survey/survey-west-station1.run.json', '西端一站 Run 存档'],
  ['handover/survey/survey-east-station1.run.json', '东端一站 Run 存档'],
  ['handover/verify/handover-verification.md', '两件原件 + 两张反例的完整交接核验报告'],
  ['handover/verify/verification-report.json', '核验器结构化结果（站/项/记录值/重算值）'],
  ['handover/verify/counterfeit-opposite-entry.csv', '反例 A：相反方向表（真西走、entry 改标 east）'],
  ['handover/verify/counterfeit-heading-tampered.csv', '反例 B：改过朝向的表（station1 heading 改号）'],
  ['handover/route/route-comparison.md', '21 档真实积分比较 + Pareto + 两个推荐'],
  ['handover/route/route-comparison.json', '路线比较机器可读结果'],
  ['handover/route/live-panel-metrics.json', '浏览器驱动原台面板逐档读数（与积分表互证）'],
  ['handover/run-lane-2x019-west/lane-2x0.19-west-at-2-segments.run.json', '两段时另存的中途档（moves=2）'],
  ['handover/run-lane-2x019-west/lane-2x0.19-west-complete.run.json', '重开后续走第三、四站后的完工档（moves=4）'],
  ['handover/run-lane-2x019-west/lane-2x0.19-west-complete.csv', '选定路线真完成五站 Station CSV'],
  ['handover/run-lane-2x019-west/lane-2x0.19-west-complete-run.png', '完工实际走迹 Run PNG'],
  ['handover/run-lane-2x019-west/lane-2x0.19-west-plate.png', '选定路线 Survey 底板 PNG'],
  ['handover/run-lane-2x019-west/evidence-station2-partial.png', '两段存档时的原台画面'],
  ['handover/run-lane-2x019-west/evidence-reopened-at-station2.png', '重开中途档后停在 station 2 的画面'],
  ['handover/run-lane-2x019-west/lane-2x0.19-west-complete-screen.png', '完工 station 4（Move 按钮禁用）画面'],
  ['handover/receiver/RX-472-A0.card.json', '接收站实卡一：v0=1.5, a=0, 上限 .5'],
  ['handover/receiver/RX-472-A0.report.json', '实卡一核验报告（接收，峰 .320625）'],
  ['handover/receiver/RX-472-AP08.card.json', '接收站实卡二：v0=1.5, a=+.08, 上限 .5'],
  ['handover/receiver/RX-472-AP08.report.json', '实卡二核验报告（退件，最紧 .630065）'],
  ['handover/receiver/receiver-summary.md', '速度卡核验汇总（含接缝两侧表）'],
  ['handover/receiver/empty-reading.json', '换空待补读数（无判定）'],
  ['handover/receiver/receiver-empty-daibu.png', '接收页初始/换空显示“待补”截图'],
  ['handover/run-lane-2x019-west/evidence-reopen-completed-after-gear-change.png', '换档改设后重开已完成试车单仍可查看（station 4）截图'],
  ['receiver.html', '交互式接收速度卡页（可交卡、换空、载入 JSON）'],
  ['sheet.html', '本换线试车单'],
  ['src/handover.mjs', '交接表几何方向核验器'],
  ['src/receiver.mjs', '速度卡 / 连续峰 / 接缝侧核验引擎'],
  ['tools/drive_app.py', 'Playwright 驱动原台实走并下载全部原件、检查接收页的脚本'],
  ['tools/check_reopen_complete.py', '换档后 Open run 重开已完成试车单的核验脚本'],
  ['tools/', '可复跑的分析与出单脚本：analyze-routes / analyze-receiver / verify-tables / build-sheet'],
];

const manifestHtml = manifest.map(([p, desc]) => {
  const exists = p === 'sheet.html' || existsSync(resolve(root, p));
  const link = p.endsWith('.mjs') || p.endsWith('.py') ? `<code>${esc(p)}</code>` : `<a href="${encodeURI(p)}">${esc(p)}</a>`;
  return `<tr><td>${link}${exists ? '' : ' <span class="tag no">缺失</span>'}</td><td style="text-align:left">${esc(desc)}</td></tr>`;
}).join('\n');

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>换线试车单 · Easement Yard（gsb_solo_472_1）</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<main>
<header>
  <h1>换线试车单</h1>
  <nav class="navlinks" aria-label="Pages">
    <a href="index.html">原工作台</a>
    <a href="sheet.html" aria-current="page">换线试车单</a>
    <a href="receiver.html">接收速度卡</a>
  </nav>
</header>

<section class="cardblock">
  <div class="pillrow">
    ${tag(true, 'Survey 西/东各实走一站：方向已核')}
    ${tag(true, '选定路线 2/0.19 已原台实走四段完工')}
    ${tag(true, '速度卡一 a=0：接收')}
    ${tag(false, '速度卡二 a=+.08：退件')}
    ${tag('pending', '换空读数：待补')}
  </div>
  <p class="muted" style="margin-top:10px">工单：Easement Yard 旧测图两头走核方向 + 西端入口换线（东端回进场方向）+ 接收站独立速度卡。出单日期 2026-12-05；分支 \`gsb_solo_472_1\`。所有数值由原台同一套真积分模块 <code>src/geometry.mjs</code>（4 节点 Gauss–Legendre）计算，实走件由无头 Chromium 操作原网页按钮下载，脚本见 <code>tools/drive_app.py</code>。</p>
  <div class="callout good"><strong>采用决定：</strong>两个需求各给一个选择——<strong>少占弧长选「段长 2 / 峰曲率 .19」（弧长 8，横移 1.496359810，max|κ′|=.095）</strong>，本单即按此档回原控件实走并完工（也是接收速度卡指定的“各段 2、峰曲率 .19 真完成件”）；<strong>少要转向变化选「段长 4 / 峰曲率 .05」（max|κ′|=.0125，弧长 16，横移 1.593077811）</strong>，留存为另一用得上的选择。可行档中 2/.20 被 2/.19 两项压住，不推荐；3/.09 为 Pareto 中间档（弧长 12、率 .03、横移 1.607244538）。</div>
</section>

<section class="cardblock" id="survey">
  <h2>一、旧测图两头走：两张 Survey PNG 与真走 CSV 核方向</h2>
  <p class="muted">旧测图纸面从两头看一模一样：本次分别从西、东在原工作台各实走一站后导出的两张 Survey PNG 字节相同（md5 均为 <code>${pngWestMd5}</code> / <code>${pngEastMd5}</code>）。方向只能用真走 CSV 的实站位置、朝向、曲率按原台积分重算，不能信文件名或 entry 列。</p>
  <div class="figrow">
    <figure><img class="survey-fig" src="handover/survey/survey-west-station1.png" alt="West entry Survey PNG">
      <figcaption><strong>西端出</strong>：Survey + West，Move 一站后导出。首实站 station 1：曲率 <strong>+0.180000000</strong>，heading +0.180000，位置 (1.993529713, 0.119722572)。<br><a href="handover/survey/survey-west-station1.png">PNG</a> · <a href="handover/survey/survey-west-station1.csv">CSV</a> · <a href="handover/survey/survey-west-station1-screen.png">操作画面</a></figcaption></figure>
    <figure><img class="survey-fig" src="handover/survey/survey-east-station1.png" alt="East entry Survey PNG">
      <figcaption><strong>东端出</strong>：Survey + East，Move 一站后导出。首实站 station 1：曲率 <strong>−0.080000000</strong>，heading −2.601593，位置 (5.671677916, 1.646289558)。<br><a href="handover/survey/survey-east-station1.png">PNG</a> · <a href="handover/survey/survey-east-station1.csv">CSV</a> · <a href="handover/survey/survey-east-station1-screen.png">操作画面</a></figcaption></figure>
  </div>
  <h3>两件原件的几何核验结论</h3>
  <div class="sheet-grid">
    <div><p>${tag(westV.verdict === 'verified-partial', '西原件：' + westV.verdictText)}</p>${surveyRowTable(wRows)}<p class="muted">核出方向 <strong>${westV.inferred.end}</strong>；${westV.completeness.label}。</p></div>
    <div><p>${tag(eastV.verdict === 'verified-partial', '东原件：' + eastV.verdictText)}</p>${surveyRowTable(eRows)}<p class="muted">核出方向 <strong>${eastV.inferred.end}</strong>；${eastV.completeness.label}。</p></div>
  </div>
  <div class="callout">只到第一个实站（CSV 仅 station 0 与 station 1 两行）也能区分方向：西出首站曲率 +.18、东出首站 −.08；同时进度明确为 <strong>1/4 段未完</strong>，不存在“已签成件”。</div>
  <h3>把相反方向的表、改过朝向的表实际拿来核（退件明细）</h3>
  <p class="muted">反例 A 是真西走 CSV 仅把 entry 改成 east（<a href="handover/verify/counterfeit-opposite-entry.csv">counterfeit-opposite-entry.csv</a>）；反例 B 是把西走 station 1 的 heading 由 +.18 改成 −.18（<a href="handover/verify/counterfeit-heading-tampered.csv">counterfeit-heading-tampered.csv</a>）。核验器均退件，并逐站逐项给出不符：</p>
  <h3 style="color:#8a3417">反例 A · 相反方向表 → ${esc(oppV.verdictText)}</h3>
  ${mismatchTable(oppV)}
  <h3 style="color:#8a3417">反例 B · 改过朝向的表 → ${esc(headV.verdictText)}</h3>
  ${mismatchTable(headV)}
  <p class="muted">完整报告：<a href="handover/verify/handover-verification.md">handover-verification.md</a> ｜ <a href="handover/verify/verification-report.json">verification-report.json</a>（可 <code>node tools/verify-tables.mjs</code> 复跑，含 16 条断言）。旧测图原件按原样存于 <code>handover/survey/</code>，未改动。</p>
</section>

<section class="cardblock" id="route">
  <h2>二、换线路线：原台 21 档真实积分比较与两个选择</h2>
  <p class="muted">工班固定西端入口（end=west）；东端出轨 heading 回 0；出口横移 y ∈ [1.45, 1.62]（含边界）；全程 |heading| ≤ .42；每实际弧距曲率变化率 max|κ′| ≤ .10。只用原台段长 {2,3,4} 与曲率档 {.05,.08,.09,.18,.19,.20,.21}，每路四段、曲率标 [0,p,0,−p,0] 线性，沿真弧积分（与网页同一模块；浏览器逐档面板读数见 <a href="handover/route/live-panel-metrics.json">live-panel-metrics.json</a>）。</p>
  <table class="data"><thead><tr><th>段长</th><th>峰曲率</th><th>弧长</th><th>出口横移 y</th><th>最大航向</th><th>max|κ′|</th><th>横移闸</th><th>航向闸</th><th>变化率闸</th><th>可装</th><th>不符原因</th></tr></thead><tbody>${routeAllRows}</tbody></table>
  <h3>可实际装的路与 Pareto 取舍（轴：弧长 ↓、max|κ′| ↓）</h3>
  <table class="data"><thead><tr><th>路线</th><th>弧长</th><th>出口横移</th><th>最大航向</th><th>max|κ′|</th><th>被谁压住</th><th>结论</th></tr></thead><tbody>${feasibleRows}</tbody></table>
  <div class="sheet-grid" style="margin-top:12px">
    <div class="callout good"><strong>需求一 · 少占弧长：${arcCh.fixture}</strong><br>
      弧长 <strong>${f(arcCh.arc, 0)}</strong>（最短）；实际出口横移 <strong>${f(arcCh.offset)}</strong>（闸内）；全程最大曲率变化率 <strong>${f(arcCh.maxCurvatureRate)}</strong>（≤.10）；最大航向 ${f(arcCh.maxHeading)}（≤.42）；东端 heading 回零。<br><em>本单采用此档回原控件实走。</em></div>
    <div class="callout good"><strong>需求二 · 少要转向变化：${steerCh.fixture}</strong><br>
      全程最大曲率变化率 <strong>${f(steerCh.maxCurvatureRate)}</strong>（全场最低，远低于 .10）；弧长 <strong>${f(steerCh.arc, 0)}</strong>；实际出口横移 <strong>${f(steerCh.offset)}</strong>（闸内）；最大航向 ${f(steerCh.maxHeading)}。</div>
  </div>
  <p class="muted">2/.20 虽在闸内（横移 1.572445、率恰 .10、航向恰 .40），但与 2/.19 同弧长而变化率更高，两项被压住，按要求不推荐。完整表：<a href="handover/route/route-comparison.md">route-comparison.md</a> ｜ <a href="handover/route/route-comparison.json">route-comparison.json</a>。</p>
</section>

<section class="cardblock" id="walk">
  <h2>三、采用档回原控件实走：两段另存 → 重开续走第三、四站</h2>
  <p class="muted">在原网页选 Track=Lane、Entry=West、Segment length=2、Peak curvature=.19，Set out 后 Move one station 两次到 station 2（已走两段，s=4，位于中点航向 .38），此时 <strong>Save run 另存</strong>为中途档（文件内 moves 恰为 2）：</p>
  <pre class="muted" style="background:#f1f0e4;border:1px solid var(--line);border-radius:8px;padding:10px;overflow:auto">${esc(JSON.stringify(partialRun, null, 2))}</pre>
  <p class="muted">随后用首页 Open run 重新打开该文件（浏览器实测状态条 “Run opened.”、station 恢复为 2，见 <a href="handover/run-lane-2x019-west/evidence-reopened-at-station2.png">重开画面</a>），再实际 Move 到 station 3、station 4；到第 4 站后 Move 按钮禁用、不可再动，完工档 moves=4：</p>
  <pre class="muted" style="background:#f1f0e4;border:1px solid var(--line);border-radius:8px;padding:10px;overflow:auto">${esc(JSON.stringify(completeRun, null, 2))}</pre>
  <h3>完工真走表（下载的 Station CSV，五个实站）</h3>
  <table class="data"><thead><tr><th>station</th><th>s</th><th>x</th><th>y</th><th>heading</th><th>curvature</th><th>incoming κ′</th><th>outgoing κ′</th></tr></thead><tbody>${walkRows}</tbody></table>
  <div class="figrow" style="margin-top:10px">
    <figure><img class="survey-fig" src="handover/run-lane-2x019-west/lane-2x0.19-west-complete-run.png" alt="Complete run trace">
      <figcaption>完工实际走迹（绿=已走，橙=车体位姿）。<a href="handover/run-lane-2x019-west/lane-2x0.19-west-complete-run.png">Run PNG</a> · <a href="handover/run-lane-2x019-west/lane-2x0.19-west-complete.csv">CSV</a> · <a href="handover/run-lane-2x019-west/lane-2x0.19-west-complete.run.json">Run JSON</a></figcaption></figure>
    <figure><img class="survey-fig" src="handover/run-lane-2x019-west/lane-2x0.19-west-complete-screen.png" alt="Complete panel screenshot">
      <figcaption>完工面板：Station 4 / Arc 8.00 / 位置 7.7806, 1.4964 / heading 0.00000 / curvature 0；Move 按钮已禁用。<a href="handover/run-lane-2x019-west/evidence-station2-partial.png">两段存档画面</a> · <a href="handover/run-lane-2x019-west/evidence-reopened-at-station2.png">重开 station2 画面</a></figcaption></figure>
  </div>
  <div class="figrow" style="margin-top:10px">
    <figure><img class="survey-fig" src="handover/run-lane-2x019-west/evidence-reopened-at-station2.png" alt="Reopened partial run at station 2">
      <figcaption>两段中途档 Save 后，经 Open run 重开：状态条 “Run opened.”，station 精确恢复为 2，随后才继续第 3、4 站。</figcaption></figure>
    <figure><img class="survey-fig" src="handover/run-lane-2x019-west/evidence-reopen-completed-after-gear-change.png" alt="Completed run reopened after changing gears">
      <figcaption>先把控件换档到 lane 4/.05 并 Set out，再 Open run 打开<strong>已完工</strong>的 2/.19 存档：控件回档、station 4、Move 禁用，仍可导出五站 CSV（<a href="handover/run-lane-2x019-west/reopened-complete-stations.csv">reopened-complete-stations.csv</a>）。</figcaption></figure>
  </div>
  <div class="callout">完工前留下了可证明的实站：两段中途档（station 2）与重开截图；没有在 station 0/2 提前签成件。换过其它档位后，这张已完成试车单的 Run JSON 仍可用 Open run 打开再看（见 <a href="tools/check_reopen_complete.py">tools/check_reopen_complete.py</a> 的换档后重开核验与截图 evidence-reopen-completed-after-gear-change.png）。</div>
</section>

<section class="cardblock" id="receiver">
  <h2>四、接收站独立速度卡核验（同一有向原轨）</h2>
  <p class="muted">接收站独立交卡；核验引擎 <code>src/receiver.mjs</code> 对这份已正确走完的 lane 2/.19 west 原轨：① 用 v(s)²=v0²+2as 在 [0,8] 核 radicand 最小点（线性，端点取最小）保证速度有定义且严格为正；② 对 f(s)=2vaκ+v³κ′ 在每段做解析驻点 + 2048 网格 + 黄金分割连续找绝对峰；③ 每个接缝两侧分别用左/右段自己的 κ′ 求值；④ ≤ 上限即收（等号可收）。交互页：<a href="receiver.html">receiver.html</a>（可手填/载卡/换空）。</p>
  ${cardBlock(cardA0, 'handover/receiver/RX-472-A0.card.json', 'handover/receiver/RX-472-A0.report.json')}
  ${cardBlock(cardAP08, 'handover/receiver/RX-472-AP08.card.json', 'handover/receiver/RX-472-AP08.report.json')}
  <div class="callout bad"><strong>接缝侧要点（a=+.08 卡）：</strong>s=6 接缝为曲率档点 κ=−.19，左邻第 3 段 κ′=−.095 侧 |f|=<strong>0.600829</strong>（超 .5），右邻第 4 段 κ′=+.095 侧 |f|=0.491897（未超）——若只信单侧斜率就会误判。全局最紧在<strong>第 4 段末端 s=8.000000（东端出轨终站侧，κ′=+.095）实值 0.630065</strong>，故该卡退件。</div>
  <div class="figrow">
    <figure><img class="survey-fig" src="handover/receiver/receiver-empty-daibu.png" alt="Empty receiver reading shows 待补">
      <figcaption>换空/初始读数只显示 <strong>待补</strong>，无判定，不沿用前卡。<a href="handover/receiver/empty-reading.json">empty-reading.json</a></figcaption></figure>
    <figure><img class="survey-fig" src="handover/receiver/receiver-card-ap08-reject.png" alt="Rejected card screenshot">
      <figcaption>a=+.08 卡页面实时退件（最紧 0.630065 @ s=8）。另见 <a href="handover/receiver/receiver-card-a0-accept.png">a=0 接收截图</a> 与 <a href="handover/receiver/receiver-summary.md">汇总 MD</a>。</figcaption></figure>
  </div>
</section>

<section class="cardblock" id="manifest">
  <h2>五、留下再查的原件与产物清单</h2>
  <table class="data"><thead><tr><th>文件</th><th>说明</th></tr></thead><tbody>${manifestHtml}</tbody></table>
  <h3>复跑方式</h3>
  <pre class="muted" style="background:#f1f0e4;border:1px solid var(--line);border-radius:8px;padding:10px;overflow:auto">python3 -m http.server 8000        # 然后打开 http://localhost:8000/ （原工作台）或本页
npm test                              # 46 项 node:test（含 handover/receiver/route-choice 新规格）
node tools/analyze-routes.mjs         # 21 档比较 -> handover/route/
node tools/analyze-receiver.mjs       # 两张速度卡 -> handover/receiver/
node tools/verify-tables.mjs          # 四件表核验 + 断言 -> handover/verify/
python3 tools/drive_app.py            # 真实浏览器操作原台、下载全部 PNG/CSV/JSON 并检查 receiver 页
node tools/build-sheet.mjs            # 由上述 JSON 重建本 sheet.html</pre>
</section>

<footer><p class="muted">Easement Yard 换线试车单 · 由实际处置结果生成 · 几何真值来自原台仓库 src/ 模块，未改原工作台行为（原 30 项测试保持通过；新增 handover/receiver/route-choice 共 16 项，<code>npm test</code> 合计 46 项全绿）。</p></footer>
</main>
</body>
</html>`;

writeFileSync(resolve(root, 'sheet.html'), html);
console.log('wrote /workspace/sheet.html', html.length, 'bytes');

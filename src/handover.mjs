// Handover verification for Easement Yard station tables.
//
// The old survey plate is geometrically the same drawing when walked from
// either end, and the CSV `entry` cell is only a label.  This checker rebuilds
// the real integrated track with the bench's own geometry and matches every
// station row by WORLD POSITION, HEADING and SIGNED CURVATURE against both
// possible traversal directions.  Only after that geometry match does it
// compare the table's declared entry.  A rejected handover names the station
// and the exact field that disagrees.

import { choices, stockOf } from './stock.mjs';
import { makeTrack, travelPose } from './geometry.mjs';

export const CSV_TOL = 2e-6; // CSV is written with 9 decimal places

export function parseStationCsv(text) {
  if (typeof text !== 'string') throw new RangeError('CSV text required.');
  const lines = text.replace(/^﻿/, '').trim().split(/\r?\n/).filter(line => line.trim().length > 0);
  if (lines.length < 2) throw new RangeError('Station CSV needs a header and at least one row.');
  const header = lines[0].split(',').map(h => h.trim());
  const required = ['track', 'entry', 'station', 's', 'x', 'y', 'heading', 'curvature'];
  for (const key of required) if (!header.includes(key)) throw new RangeError(`CSV missing column ${key}.`);
  const rows = lines.slice(1).map((line, index) => {
    const cells = line.split(',');
    const row = {};
    header.forEach((h, i) => { row[h] = (cells[i] ?? '').trim(); });
    row.__line = index + 2;
    row.station = Number(row.station);
    for (const key of ['s', 'x', 'y', 'heading', 'curvature', 'incoming_slope', 'outgoing_slope']) {
      if (row[key] !== undefined && row[key] !== '') row[key] = Number(row[key]);
    }
    return row;
  });
  return Object.freeze({ header: Object.freeze(header), rows: Object.freeze(rows) });
}

export function wrapAngle(delta) {
  let d = delta % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function asNumberOrNull(value) {
  if (value === '' || value === undefined || value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function fieldDiff(row, expected) {
  const items = [];
  const push = (field, recordedRaw, expectedValue, kind = 'number') => {
    const recorded = asNumberOrNull(recordedRaw);
    if (recorded === null && (expectedValue === null || expectedValue === undefined)) {
      items.push({ station: row.station, field, recorded: null, expected: null, diff: 0, pass: true, note: '两端无该侧斜率（终站侧留空）' });
      return;
    }
    if (recorded === null) {
      items.push({ station: row.station, field, recorded: null, expected: Number(expectedValue),
        diff: null, pass: false, note: '记录缺该字段' });
      return;
    }
    const expectedNum = expectedValue === null || expectedValue === undefined ? null : Number(expectedValue);
    const diff = kind === 'angle' ? wrapAngle(recorded - expectedNum) : recorded - expectedNum;
    const pass = expectedNum !== null && Math.abs(diff) <= CSV_TOL;
    items.push({ station: row.station, field, recorded, expected: expectedNum, diff, pass });
  };
  push('x', row.x, expected.x);
  push('y', row.y, expected.y);
  push('heading', row.heading, expected.heading, 'angle');
  push('curvature', row.curvature, expected.curvature);
  push('incoming_slope', row.incoming_slope, expected.incoming);
  push('outgoing_slope', row.outgoing_slope, expected.outgoing);
  return items;
}

// Reproduce panel.mjs probe construction for a row: the pose plus the two
// adjacent segment slope labels the Station CSV writes.
function expectedProbe(track, row, end) {
  const s = Number(row.s);
  const pose = travelPose(track, s, end);
  const index = Number(row.station);
  const incoming = index > 0 ? travelPose(track, s, end, 'before').slope : null;
  const outgoing = index < track.pieces.length ? travelPose(track, s, end).slope : null;
  return { ...pose, incoming, outgoing };
}

// Candidate fixture sets: the fixed survey stock, or every legal lane fixture
// from the original control grades.
function candidateControls(trackName, controls) {
  if (controls) return [controls];
  if (trackName === 'survey') return [{ name: 'survey', length: 2, peak: 0.19, end: 'west' }];
  if (trackName === 'lane') {
    const out = [];
    for (const length of choices.lengths) for (const peak of choices.peaks) {
      out.push({ name: 'lane', length, peak, end: 'west' });
    }
    return out;
  }
  throw new RangeError(`Unknown track type in CSV: ${trackName}`);
}

// Match a parsed table against geometry. Returns every candidate that matches
// all rows within CSV tolerance.
export function matchTable(parsed, controlsOverride) {
  const { rows } = parsed;
  const trackName = rows[0]?.track;
  const matches = [];
  const tried = [];
  for (const controls of candidateControls(trackName, controlsOverride)) {
    const stock = stockOf(controls);
    const track = makeTrack(stock);
    for (const end of ['west', 'east']) {
      const perRow = rows.map(row => {
        const pose = expectedProbe(track, row, end);
        const items = fieldDiff(row, pose);
        return { row, pose, items, bad: items.filter(i => !i.pass) };
      });
      const badCount = perRow.reduce((n, r) => n + r.bad.length, 0);
      const candidate = { controls: { ...controls, end }, end, track, perRow, badCount };
      tried.push(candidate);
      if (badCount === 0) matches.push(candidate);
    }
  }
  return { matches, tried };
}

function fmt(v, digits = 9) {
  if (typeof v !== 'number') return String(v);
  return (Math.abs(v) < 5e-10 ? 0 : v).toFixed(digits);
}

// Full handover check of a CSV text.
export function verifyCsv(text, options = {}) {
  const parsed = parseStationCsv(text);
  const { rows, header } = parsed;
  const declaredEntries = [...new Set(rows.map(r => r.entry))];
  const declaredTracks = [...new Set(rows.map(r => r.track))];
  const declaredEntry = declaredEntries.length === 1 ? declaredEntries[0] : null;
  const declaredTrack = declaredTracks.length === 1 ? declaredTracks[0] : null;

  const { matches, tried } = matchTable(parsed, options.controls ?? null);

  // Prefer a unique geometry match; if several (e.g. symmetric lane grades),
  // keep all but report the first as the inferred direction.
  const geometryMatch = matches[0] ?? null;
  const inferredEnd = geometryMatch?.end ?? null;
  const inferredControls = geometryMatch ? geometryMatch.controls : null;

  const pieceCount = inferredControls
    ? stockOf(inferredControls).knots.length - 1
    : (declaredTrack === 'survey' ? 4 : null);
  const maxStation = Math.max(...rows.map(r => r.station));
  const stationCount = rows.length;
  const finished = pieceCount !== null && maxStation >= pieceCount;
  const progress = pieceCount === null ? null : {
    pieces: pieceCount,
    stationsReached: maxStation,
    movesMade: maxStation,
    complete: finished,
    state: finished ? 'complete' : (maxStation <= 1 ? 'first-real-station-only' : 'partial'),
    label: finished ? `已走完 ${pieceCount} 段（终站 station ${pieceCount}）`
      : `只到第 ${maxStation} 个实站（共 ${pieceCount} 段，未完；已走 ${maxStation}/${pieceCount} 段）`,
  };

  // Build the discrepancy list against the DECLARED direction (the handover
  // claim), so a wrong label produces station/field-level rejection items.
  let claimedCheck = null;
  if (declaredEntry && ['west', 'east'].includes(declaredEntry) && declaredTrack) {
    const controlsForClaim = options.controls ?? (declaredTrack === 'survey'
      ? { name: 'survey', length: 2, peak: 0.19, end: declaredEntry }
      : (geometryMatch && geometryMatch.controls.name === 'lane'
        ? { ...geometryMatch.controls, end: declaredEntry }
        : options.controls));
    if (controlsForClaim) {
      const track = makeTrack(stockOf(controlsForClaim));
      claimedCheck = rows.map(row => {
        const pose = expectedProbe(track, row, declaredEntry);
        return { station: row.station, s: row.s, items: fieldDiff(row, pose),
          mismatches: fieldDiff(row, pose).filter(i => !i.pass) };
      });
    }
  }

  const labelContradiction = inferredEnd !== null && declaredEntry !== null && inferredEnd !== declaredEntry;
  const geometryMismatch = matches.length === 0;
  const claimedMismatches = claimedCheck ? claimedCheck.flatMap(r => r.mismatches) : [];

  const mismatches = [];
  if (labelContradiction) {
    // Anchor the direction contradiction at the first moved real station.
    const firstMoved = rows.find(r => r.station >= 1) ?? rows[0];
    const claimed = claimedCheck?.find(r => r.station === firstMoved.station);
    for (const field of ['curvature', 'heading', 'x', 'y']) {
      const item = claimed?.items.find(i => i.field === field && !i.pass);
      if (item) mismatches.push({ ...item, kind: 'direction-label',
        note: `表内 entry=${declaredEntry}，但实站几何匹配的是 ${inferredEnd} 端` });
    }
    if (mismatches.length === 0) {
      mismatches.push({ station: firstMoved.station, field: 'entry', recorded: declaredEntry,
        expected: inferredEnd, diff: null, pass: false, kind: 'direction-label',
        note: 'entry 标签与实站位置/朝向/曲率不符' });
    }
  }
  for (const m of claimedMismatches) {
    if (!mismatches.some(x => x.station === m.station && x.field === m.field)) mismatches.push(m);
  }
  if (geometryMismatch && mismatches.length === 0) {
    const worst = tried.flatMap(c => c.perRow.flatMap(r => r.bad)).sort((a, b) => Math.abs(b.diff ?? 0) - Math.abs(a.diff ?? 0))[0];
    mismatches.push(worst ?? { station: rows[0].station, field: 'geometry', recorded: null, expected: null, diff: null, pass: false,
      note: '没有任何合法原台配置×方向能同时拟合全部实站' });
  }

  const rejected = mismatches.length > 0 || geometryMismatch;
  const verdict = rejected ? 'rejected' : (finished ? 'verified-complete' : 'verified-partial');

  return Object.freeze({
    verdict,
    verdictText: rejected ? '退件' : (finished ? '核验通过·全程完成' : '方向核验通过·行程未完'),
    declared: Object.freeze({ track: declaredTrack, entries: Object.freeze(declaredEntries), entry: declaredEntry }),
    inferred: Object.freeze(inferredControls ? {
      track: inferredControls.name, length: inferredControls.length, peak: inferredControls.peak,
      end: inferredEnd, matchedRows: rows.length,
    } : null),
    completeness: progress ? Object.freeze(progress) : null,
    rowCount: stationCount,
    header: Object.freeze(header),
    rows: Object.freeze(rows.map(r => ({ ...r }))),
    matches: Object.freeze(matches.map(m => ({ end: m.end, controls: m.controls, badCount: m.badCount }))),
    claimedCheck: claimedCheck ? Object.freeze(claimedCheck.map(r => ({
      station: r.station, s: r.s,
      items: Object.freeze(r.items),
      mismatches: Object.freeze(r.mismatches),
    }))) : null,
    mismatches: Object.freeze(mismatches.map(m => ({ ...m }))),
    reportLines: buildReportLines({ verdict, verdictText: rejected ? '退件' : (finished ? '核验通过·全程完成' : '方向核验通过·行程未完'),
      declaredEntry, inferredEnd, declaredTrack, progress, mismatches, rows }),
  });
}

function buildReportLines({ verdictText, declaredEntry, inferredEnd, declaredTrack, progress, mismatches, rows }) {
  const lines = [];
  lines.push(`交接核验结论：${verdictText}`);
  lines.push(`表内声明：track=${declaredTrack} entry=${declaredEntry ?? '(多值/缺失)'}`);
  lines.push(`几何实推方向：${inferredEnd ?? '无法匹配任何原台配置'}`);
  if (progress) lines.push(`未完状态：${progress.label}`);
  lines.push(`实站行数：${rows.length}（含 station 0  set-out 位；第一个移动实站为 station 1）`);
  if (mismatches.length) {
    lines.push('不符项（站/项/记录值/原台重算值/差）：');
    for (const m of mismatches) {
      lines.push(`  - station ${m.station} · ${m.field}: recorded=${m.recorded ?? '—'} expected=${m.expected ?? '—'} diff=${m.diff === null ? '—' : fmt(m.diff, 9)}${m.note ? `；${m.note}` : ''}`);
    }
  } else {
    lines.push('各实站 x/y/heading/curvature 与原台真实积分一致（容差 2e-6）。');
  }
  return Object.freeze(lines);
}

// Render a compact Markdown rejection/verification report.
export function toMarkdown(result, title) {
  const out = [];
  out.push(`# ${title ?? 'Easement Yard 交接核验报告'}`);
  out.push('');
  out.push(`- 结论：**${result.verdictText}**（机器判定 ${result.verdict}）`);
  out.push(`- 表内声明：track=\`${result.declared.track}\`，entry=\`${result.declared.entry}\`（列内出现：${result.declared.entries.join(', ')}）`);
  out.push(`- 实站几何核出：${result.inferred ? `track=\`${result.inferred.track}\` length=${result.inferred.length} peak=${result.inferred.peak}，方向 **${result.inferred.end}**` : '无匹配'}`);
  if (result.completeness) {
    out.push(`- 进度/未完状态：${result.completeness.label}（station 最大=${result.completeness.stationsReached}，四段制完成 station=${result.completeness.pieces}）`);
  }
  out.push('');
  if (result.mismatches.length) {
    out.push('## 退件须说明的不符项');
    out.push('');
    out.push('| 站 | 项 | 表内记录 | 原台重算 | 差 | 说明 |');
    out.push('| --- | --- | --- | --- | --- | --- |');
    for (const m of result.mismatches) {
      out.push(`| ${m.station} | ${m.field} | ${m.recorded ?? '—'} | ${m.expected ?? '—'} | ${m.diff === null ? '—' : m.diff.toFixed(9)} | ${m.note ?? ''} |`);
    }
  } else {
    out.push('## 逐项核对');
    out.push('');
    out.push('| station | s | x | y | heading | curvature | 结果 |');
    out.push('| --- | --- | --- | --- | --- | --- | --- |');
    for (const r of result.rows) {
      out.push(`| ${r.station} | ${fmt(r.s)} | ${fmt(r.x)} | ${fmt(r.y)} | ${fmt(r.heading)} | ${fmt(r.curvature)} | 一致 |`);
    }
  }
  out.push('');
  out.push('> 方向由实站位置、朝向、曲率按原台 Gauss–Legendre 真积分重算，不采信文件名或 entry 列。');
  return out.join('\n');
}

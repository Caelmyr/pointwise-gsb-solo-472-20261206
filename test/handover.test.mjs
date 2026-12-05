import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setOut, advance, readRun } from '../src/travel.mjs';
import { stationCsv } from '../src/records.mjs';
import { verifyCsv, parseStationCsv } from '../src/handover.mjs';

const surveyCsv = end => stationCsv(readRun(advance(setOut({ name: 'survey', end }))));
const completeLaneCsv = () => {
  let s = setOut({ name: 'lane', length: 2, peak: 0.19, end: 'west' });
  for (let i = 0; i < 4; i++) s = advance(s);
  return stationCsv(readRun(s));
};

test('handover | genuine west one-station table is geometry-verified as west and still incomplete', () => {
  const r = verifyCsv(surveyCsv('west'));
  assert.equal(r.verdict, 'verified-partial');
  assert.equal(r.inferred.end, 'west');
  assert.equal(r.declared.entry, 'west');
  assert.equal(r.completeness.complete, false);
  assert.equal(r.completeness.stationsReached, 1);
  assert.equal(r.rowCount, 2); // station 0 set-out + first moved station 1
  const st1 = r.rows.find(row => row.station === 1);
  assert.ok(Math.abs(st1.curvature - 0.18) < 1e-9);
  assert.ok(Math.abs(st1.heading - 0.18) < 1e-9);
  assert.equal(r.mismatches.length, 0);
});

test('handover | genuine east one-station table is geometry-verified as east with first curvature -0.08', () => {
  const r = verifyCsv(surveyCsv('east'));
  assert.equal(r.verdict, 'verified-partial');
  assert.equal(r.inferred.end, 'east');
  assert.equal(r.completeness.complete, false);
  const st1 = r.rows.find(row => row.station === 1);
  assert.ok(Math.abs(st1.curvature + 0.08) < 1e-9);
  assert.ok(st1.heading < -2.6 && st1.heading > -2.7);
  assert.equal(r.mismatches.length, 0);
});

test('handover | opposite-direction label on the real west walk is rejected at station 1 curvature', () => {
  const tampered = surveyCsv('west').split('\n').map((line, i) => {
    if (i === 0 || !line) return line;
    const cells = line.split(',');
    cells[1] = 'east';
    return cells.join(',');
  }).join('\n');
  const r = verifyCsv(tampered);
  assert.equal(r.verdict, 'rejected');
  assert.equal(r.inferred.end, 'west'); // geometry still says west
  const m = r.mismatches.find(x => x.station === 1 && x.field === 'curvature');
  assert.ok(m, 'must name station 1 curvature');
  assert.equal(m.recorded, 0.18);
  assert.ok(Math.abs(m.expected - (-0.08)) < 1e-9);
  assert.ok(m.note.includes('west'));
  const h = r.mismatches.find(x => x.station === 1 && x.field === 'heading');
  assert.ok(h && Math.abs(h.expected - (-2.601592654)) < 1e-6);
});

test('handover | heading changed table is rejected naming station 1 heading with the exact delta', () => {
  const tampered = surveyCsv('west').split('\n').map((line, i) => {
    if (i === 0 || !line) return line;
    const cells = line.split(',');
    if (Number(cells[2]) === 1) cells[6] = '-0.180000000';
    return cells.join(',');
  }).join('\n');
  const r = verifyCsv(tampered);
  assert.equal(r.verdict, 'rejected');
  const m = r.mismatches.find(x => x.station === 1 && x.field === 'heading');
  assert.ok(m);
  assert.equal(m.recorded, -0.18);
  assert.ok(Math.abs(m.expected - 0.18) < 1e-9);
  assert.ok(Math.abs(m.diff + 0.36) < 1e-9);
});

test('handover | a fully walked four-segment lane table verifies complete', () => {
  const r = verifyCsv(completeLaneCsv());
  assert.equal(r.verdict, 'verified-complete');
  assert.equal(r.inferred.end, 'west');
  assert.equal(r.inferred.length, 2);
  assert.equal(r.inferred.peak, 0.19);
  assert.equal(r.completeness.complete, true);
  assert.equal(r.completeness.stationsReached, 4);
  assert.equal(r.mismatches.length, 0);
});

test('handover | malformed tables fail deterministically', () => {
  assert.throws(() => parseStationCsv('not,a,csv\n1,2'));
  assert.throws(() => verifyCsv('track,entry\n'));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choices, gate, stockOf } from '../src/stock.mjs';
import { makeTrack } from '../src/geometry.mjs';

function metrics(length, peak) {
  const track = makeTrack(stockOf({ name: 'lane', length, peak, end: 'west' }));
  const feasible = track.end.y >= gate.lowOffset && track.end.y <= gate.highOffset &&
    Math.abs(track.end.heading) < 1e-10 &&
    track.maxHeading <= gate.maxHeading + 1e-12 &&
    track.maxSlope <= gate.maxSlope;
  return { length, peak, arc: track.total, offset: track.end.y, maxHeading: track.maxHeading,
    maxRate: track.maxSlope, feasible };
}

const all = [];
for (const length of choices.lengths) for (const peak of choices.peaks) all.push(metrics(length, peak));
const feasible = all.filter(r => r.feasible);

test('route choice | exactly four fixtures are installable and match the bench gate', () => {
  assert.deepEqual(feasible.map(r => `${r.length}/${r.peak}`), ['2/0.19', '2/0.2', '3/0.09', '4/0.05']);
  // The two canonical near misses from the original suite stay outside.
  assert.equal(metrics(3, 0.08).offset < 1.45, true);
  assert.equal(metrics(2, 0.21).maxRate > 0.1, true);
});

test('route choice | proven values for the two recommended choices', () => {
  const arcFirst = metrics(2, 0.19);
  assert.equal(arcFirst.arc, 8);
  assert.ok(Math.abs(arcFirst.offset - 1.496359810) < 1e-8);
  assert.ok(Math.abs(arcFirst.maxHeading - 0.38) < 1e-12);
  assert.ok(Math.abs(arcFirst.maxRate - 0.095) < 1e-12);

  const steerFirst = metrics(4, 0.05);
  assert.equal(steerFirst.arc, 16);
  assert.ok(Math.abs(steerFirst.offset - 1.593077811) < 1e-8);
  assert.ok(Math.abs(steerFirst.maxHeading - 0.2) < 1e-12);
  assert.ok(Math.abs(steerFirst.maxRate - 0.0125) < 1e-12);
});

test('route choice | 2/0.20 is dominated by 2/0.19 and must not be recommended', () => {
  const a = metrics(2, 0.19);
  const b = metrics(2, 0.2);
  assert.equal(a.arc, b.arc);
  assert.ok(a.maxRate < b.maxRate);
  assert.ok(a.offset >= gate.lowOffset && a.offset <= gate.highOffset);
  assert.ok(b.offset >= gate.lowOffset && b.offset <= gate.highOffset);
  // Pareto fronts: 2/.19 (arc min), 3/.09 (middle), 4/.05 (rate min); 2/.20 dominated.
  const fronts = feasible.filter(r => !feasible.some(o =>
    (o.arc <= r.arc + 1e-12 && o.maxRate <= r.maxRate + 1e-12) &&
    (o.arc < r.arc - 1e-12 || o.maxRate < r.maxRate - 1e-12)));
  assert.deepEqual(fronts.map(r => `${r.length}/${r.peak}`), ['2/0.19', '3/0.09', '4/0.05']);
  // The task's adopted and receiver-tested piece is the arc-first choice.
  assert.equal([...feasible].sort((x, y) => x.arc - y.arc || x.maxRate - y.maxRate)[0].peak, 0.19);
});

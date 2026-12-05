import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stockOf } from '../src/stock.mjs';
import { makeTrack } from '../src/geometry.mjs';
import { evaluateCard, emptyReading, signalAt } from '../src/receiver.mjs';

// The task's fixed true completed piece: four segments of length 2, peak .19,
// walked from the west entry (handover/run-lane-2x019-west evidence).
const track = makeTrack(stockOf({ name: 'lane', length: 2, peak: 0.19, end: 'west' }));
const CARD_A0 = { cardId: 'T-A0', v0: 1.5, a: 0, limit: 0.5 };
const CARD_AP08 = { cardId: 'T-AP08', v0: 1.5, a: 0.08, limit: 0.5 };

test('receiver | card a=0 is accepted and the signal is the constant slope term 0.320625', () => {
  const r = evaluateCard(track, CARD_A0);
  assert.equal(r.accepted, true);
  assert.equal(r.verdict, 'accept');
  assert.ok(r.speed.ok);
  assert.ok(Math.abs(r.maxAbs - 1.5 ** 3 * 0.095) < 1e-12);
  assert.ok(Math.abs(r.maxAbs - 0.320625) < 1e-9);
  for (const seg of r.segments) {
    assert.ok(Math.abs(seg.peak.abs - 0.320625) < 1e-9);
  }
  assert.ok(r.tightest.segment >= 1 && r.tightest.segment <= 4);
});

test('receiver | card a=+0.08 is rejected with the exact tightest segment, mileage and value', () => {
  const r = evaluateCard(track, CARD_AP08);
  assert.equal(r.accepted, false);
  assert.equal(r.verdict, 'reject');
  assert.ok(r.speed.ok, 'positive speed law still holds for a=+.08');
  assert.equal(r.tightest.segment, 4);
  assert.ok(Math.abs(r.tightest.s - 8) < 1e-12);
  assert.equal(r.tightest.location, 'segment-end');
  assert.ok(Math.abs(r.maxAbs - 0.6300654469) < 1e-9, `maxAbs=${r.maxAbs}`);
  assert.ok(r.maxAbs > 0.5);
  // The s=6 joint must be checked on both sides with each side's own slope:
  // left = segment 3 end (kappa'=-0.095) exceeds; right = segment 4 start
  // (kappa'=+0.095) is within the limit.
  const s6Left = r.seams.find(q => Math.abs(q.s - 6) < 1e-12 && q.side === 'left');
  const s6Right = r.seams.find(q => Math.abs(q.s - 6) < 1e-12 && q.side === 'right');
  assert.equal(s6Left.curvatureRate, -0.095);
  assert.equal(s6Right.curvatureRate, 0.095);
  assert.ok(Math.abs(s6Left.abs - 0.600829) < 1e-6);
  assert.ok(Math.abs(s6Right.abs - 0.491897) < 1e-6);
  assert.ok(s6Left.abs > 0.5 && s6Right.abs < 0.5);
});

test('receiver | peak search is continuous and never below a dense brute-force scan', () => {
  const r = evaluateCard(track, CARD_AP08);
  let brute = 0;
  for (const piece of track.pieces) {
    for (let i = 0; i <= 20000; i++) {
      const u = (piece.length * i) / 20000;
      brute = Math.max(brute, Math.abs(signalAt(piece, u, CARD_AP08).f));
    }
  }
  assert.ok(r.maxAbs >= brute - 1e-10);
  assert.ok(Math.abs(r.maxAbs - brute) < 1e-6);
});

test('receiver | a peak exactly on the limit is accepted (inclusive gate)', () => {
  const boundary = evaluateCard(track, CARD_A0);
  const r = evaluateCard(track, { ...CARD_A0, limit: boundary.maxAbs });
  assert.equal(r.withinLimit, true);
  assert.equal(r.accepted, true);
});

test('receiver | a speed law with no real/positive speed fails before the lateral gate', () => {
  const r = evaluateCard(track, { v0: 1.5, a: -1, limit: 0.5 }); // R(8)=2.25-16 < 0
  assert.equal(r.speed.defined, false);
  assert.equal(r.speed.ok, false);
  assert.equal(r.accepted, false);
  assert.equal(r.tightest, null);
  assert.ok(r.violations.some(v => v.includes('无实数定义')));
});

test('receiver | empty reading is explicit 待补 with no verdict and no reused result', () => {
  const e = emptyReading();
  assert.equal(e.state, 'pending');
  assert.equal(e.label, '待补');
  assert.equal(e.verdict, null);
  assert.ok(e.message.includes('不沿用'));
});

test('receiver | invalid cards throw', () => {
  assert.throws(() => evaluateCard(track, { v0: 0, a: 0, limit: 0.5 }));
  assert.throws(() => evaluateCard(track, { v0: 1.5, a: 'x', limit: 0.5 }));
  assert.throws(() => evaluateCard(track, null));
});

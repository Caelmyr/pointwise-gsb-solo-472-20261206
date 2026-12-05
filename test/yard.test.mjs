import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choices, setup, stockOf } from '../src/stock.mjs';
import { canonicalPose, makeTrack, travelPose } from '../src/geometry.mjs';
import { advance, readRun, setOut } from '../src/travel.mjs';
import { openRun, saveRun } from '../src/archive.mjs';
import { plateTrace, stationCsv } from '../src/records.mjs';
import { initialControls, operate, panel } from '../src/panel.mjs';

const survey = end => setOut({ name:'survey', end });
const lane = (length, peak) => setOut({ name:'lane', length, peak });
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
const complete = state => Array.from({ length: 4 }).reduce(advance, state);
const tracks = () => makeTrack(stockOf(initialControls));

test('stock | survey geometry belongs to both real entry ends', () => {
  assert.equal(stockOf(survey('west').controls), stockOf(survey('east').controls));
  assert.deepEqual(stockOf(initialControls).knots, [0,.18,.05,.08,0]);
});
test('stock | lane alternates the signed peak', () => assert.deepEqual(stockOf(lane(3,.09).controls).knots,[0,.09,0,-.09,0]));
test('stock | rails have 21 actual configurations', () => assert.equal(choices.lengths.length*choices.peaks.length,21));
test('stock | a free-text value cannot appear as an installed fixture', () => assert.throws(() => stockOf({ name:'lane', length:3.5, peak:.09 })));
test('stock | an undocumented entry and type both reject', () => {
  assert.throws(() => setup({ name:'lane', end:'top' }));
  assert.throws(() => setup({ name:'custom' }));
});

test('geometry | arc length and integrated world chord are different', () => {
  const { track }=readRun(lane(2,.19));
  near(track.total,8); near(track.end.x,7.780579631); near(track.end.y,1.496359810);
  assert.ok(Math.hypot(track.end.x,track.end.y) < 7.93);
});
test('geometry | a straight constant section has zero offset', () => {
  const track=makeTrack({ length:2, knots:[0,0] });
  near(track.end.x,2); near(track.end.y,0); near(track.maxHeading,0);
});
test('geometry | reversing keeps world coordinates and changes the signed direction', () => {
  const track=tracks(); const a=travelPose(track,6,'west'); const b=travelPose(track,2,'east');
  assert.equal(a.x,b.x); assert.equal(a.y,b.y); near(a.curvature,.08); near(b.curvature,-.08);
  near(Math.cos(b.heading),-Math.cos(a.heading)); near(Math.sin(b.heading),-Math.sin(a.heading));
});
test('geometry | continuous heading includes the interior turning point', () => {
  const track=makeTrack({length:4, knots:[.3,-.1]});
  near(track.maxHeading,.45); near(track.end.heading,.4);
});
test('geometry | track access refuses invalid arc distance', () => {
  assert.throws(()=>canonicalPose(tracks(),-1)); assert.throws(()=>canonicalPose(tracks(),9));
});

test('travel | the same station retains both distinct curvature slopes', () => {
  const r=readRun(advance(lane(2,.19)));
  near(r.pose.incoming,.095); near(r.pose.outgoing,-.095); near(r.pose.curvature,.19);
});
test('travel | a near miss beyond either end of the gate is refused', () => {
  assert.equal(readRun(lane(3,.08)).selectable,false); assert.equal(readRun(lane(2,.21)).selectable,false);
  for(const [q,k] of [[2,.19],[3,.09],[4,.05]]) assert.equal(readRun(lane(q,k)).selectable,true);
});
test('travel | ready geometry is separate from real completed progress', () => {
  const s=lane(2,.19); assert.ok(readRun(s).selectable); assert.ok(!readRun(s).finished);
  assert.equal(readRun(complete(s)).finished,true);
});
test('travel | safe extra movement at the final station is a no-op', () => {
  const s=complete(survey('east')); assert.equal(advance(s),s); assert.equal(readRun(s).probes.length,5);
});
test('travel | stroke rate is independent of entry end even when the curvatures are not', () => {
  const a=readRun(advance(survey('west'))); const b=readRun(advance(survey('east')));
  assert.equal(a.track.maxSlope,b.track.maxSlope); near(a.pose.curvature,.18); near(b.pose.curvature,-.08);
});

test('archive | the restored partial move continues at exactly the third station', () => {
  const state=advance(advance(lane(3,.09))); const reopened=openRun(saveRun(state));
  assert.deepEqual(reopened,state); assert.equal(readRun(advance(reopened)).pose.s,9);
});
test('archive | actual direction is preserved during reopen', () => {
  const r=readRun(openRun(saveRun(advance(survey('east')))));
  assert.equal(r.controls.end,'east'); near(r.pose.curvature,-.08);
});
test('archive | excessive progress and counterfeit events are rejected', () => {
  const packet=JSON.parse(saveRun(survey('west')));
  for(const moves of [['arrival'],Array(5).fill('station')]) assert.throws(()=>openRun(JSON.stringify({...packet,moves})));
});
test('archive | derived claims cannot override the original actions', () => {
  const packet=JSON.parse(saveRun(survey('west')));
  const reopened=openRun(JSON.stringify({...packet,station:4,finished:true}));
  assert.equal(reopened.station,0);
});
test('archive | malformed and incomplete records fail deterministically', () => {
  assert.throws(()=>openRun('invalid')); assert.throws(()=>openRun(JSON.stringify({schema:'easement-yard/run@1',moves:[],controls:{name:'survey'}})));
});

test('records | two opposite physical traversals export the same real survey path', () => {
  const west=readRun(advance(survey('west'))); const east=readRun(advance(survey('east')));
  assert.deepEqual(plateTrace(west,'survey'),plateTrace(east,'survey'));
  assert.notDeepEqual(plateTrace(west,'run'),plateTrace(east,'run'));
});
test('records | an unadvanced run includes just the real initial pose', () => {
  const r=readRun(survey('east')); const points=plateTrace(r,'run');
  assert.equal(points.length,1); near(points[0].x,r.track.end.x);
});
test('records | actual station tape keeps zero and unavailable sides distinct', () => {
  const rows=stationCsv(readRun(complete(lane(2,.19)))).trimEnd().split('\n');
  assert.equal(rows.length,6); assert.ok(rows[1].endsWith(',,0.095000000')); assert.ok(rows[5].endsWith('0.095000000,'));
  assert.equal(rows[3].split(',')[7],'0.000000000');
});
test('records | a reversed card is stamped with the true end and first negative curvature', () => {
  const line=stationCsv(readRun(advance(survey('east')))).trimEnd().split('\n')[2].split(',');
  assert.equal(line[1],'east'); assert.equal(line[7],'-0.080000000');
});
test('records | live line stops before untravelled stations', () => {
  const r=readRun(advance(lane(4,.05)));
  assert.equal(plateTrace(r,'run').at(-1).s,4); assert.equal(plateTrace(r,'survey').at(-1).s,16);
});

test('panel | actual controls drive the physical state and distinguish gate from completion', () => {
  const s=operate(null,{type:'set',controls:{name:'lane',length:2,peak:.19,end:'west'}});
  assert.equal(panel(s).status,'Within gate'); assert.equal(panel(s).finished,false);
  assert.equal(panel(operate(s,{type:'step'})).display.station,'1');
});
test('panel | changing the settings sets out a fresh actual run', () => {
  const s=operate(complete(survey('west')),{type:'set',controls:initialControls}); assert.equal(s.station,0);
});
test('panel | blocked geometry reports the actual measured near miss', () => {
  const p=panel(lane(3,.08)); assert.equal(p.status,'Outside gate'); assert.equal(p.display.offset,'1.43104');
});
test('panel | first survey station reports the independent signed curvature', () => {
  assert.equal(panel(advance(survey('east'))).display.curvature,'-0.08000');
});
test('panel | no unsupported action is interpreted as a move', () => assert.throws(()=>operate(survey('east'),{type:'preview'})));

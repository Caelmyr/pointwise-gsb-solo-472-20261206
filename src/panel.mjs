import { advance, readRun, setOut } from './travel.mjs';

export const initialControls = Object.freeze({ name: 'survey', length: 2, peak: .19, end: 'west' });

export function operate(state, action) {
  if (action.type === 'set') return setOut(action.controls);
  if (action.type === 'step') return advance(state);
  throw new Error('Unexpected yard control.');
}

const fmt = (value, places = 5) => (Math.abs(value) < 5e-7 ? 0 : value).toFixed(places);

export function panel(state) {
  const reading = readRun(state);
  const { controls, pose, track, finished, selectable } = reading;
  return { reading, finished, entry: controls.end,
    display: { station: String(reading.station), arc: fmt(pose.s, 2),
      position: `${fmt(pose.x, 4)}, ${fmt(pose.y, 4)}`,
      heading: fmt(pose.heading), curvature: fmt(pose.curvature), length: fmt(track.total, 2),
      offset: fmt(track.end.y), peak: fmt(track.maxSlope) },
    status: controls.name === 'survey' ? 'Survey rail' : selectable ? 'Within gate' : 'Outside gate' };
}

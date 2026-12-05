import { canonicalPose, travelPose } from './geometry.mjs';

export function plateTrace(reading, mode) {
  const { track, controls, pose } = reading;
  if (!['survey', 'run'].includes(mode)) throw new RangeError('Unknown plate type.');
  const end = mode === 'survey' ? track.total : pose.s;
  const count = Math.ceil(end * 24);
  const along = (distance) => mode === 'survey' ? canonicalPose(track, distance) : travelPose(track, distance, controls.end);
  return Array.from({ length: count + 1 }, (_, step) => along(count ? end * (step / count) : 0));
}

const number = value => value === null ? '' : (Math.abs(value) < 5e-10 ? 0 : value).toFixed(9);

export function stationCsv(reading) {
  const { controls, probes } = reading;
  const header = 'track,entry,station,s,x,y,heading,curvature,incoming_slope,outgoing_slope';
  const lines = probes.map(pose => [controls.name, controls.end, pose.station,
    ...[pose.s,pose.x,pose.y,pose.heading,pose.curvature,pose.incoming,pose.outgoing].map(number)].join(','));
  return `${[header, ...lines].join('\n')}\n`;
}

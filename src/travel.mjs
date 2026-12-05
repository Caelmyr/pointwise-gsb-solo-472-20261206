import { gate, setup, stockOf } from './stock.mjs';
import { makeTrack, travelPose } from './geometry.mjs';

export function setOut(controls) {
  return Object.freeze({ controls: setup(controls), station: 0 });
}

export function advance(state) {
  const last = stockOf(state.controls).knots.length - 1;
  if (state.station === last) return state;
  return Object.freeze({ controls: state.controls, station: state.station + 1 });
}

export function readRun(state) {
  const { controls, station } = state;
  const stock = stockOf(controls);
  const track = makeTrack(stock);
  const probes = Array.from({ length: station + 1 }, (_, index) => {
    const s = index * stock.length;
    return { ...travelPose(track, s, controls.end), station: index,
      incoming: index > 0 ? travelPose(track, s, controls.end, 'before').slope : null,
      outgoing: index < track.pieces.length ? travelPose(track, s, controls.end).slope : null };
  });
  const finished = station === track.pieces.length;
  const selectable = controls.name === 'lane' && track.end.y >= gate.lowOffset && track.end.y <= gate.highOffset &&
    Math.abs(track.end.heading) < 1e-10 && track.maxHeading <= gate.maxHeading + 1e-12 && track.maxSlope <= gate.maxSlope;
  return { controls, station, track, probes, pose: probes.at(-1), finished, selectable };
}

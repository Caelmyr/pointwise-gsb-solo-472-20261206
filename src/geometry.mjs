// Paired nodes and weights for Gauss–Legendre integration over a finite interval.
const quadrature = [
  [.1834346424956498, .362683783378362], [.525532409916329, .3137066458778873],
  [.7966664774136267, .2223810344533745], [.9602898564975363, .1012285362903763],
];
const radians = Math.PI * 2;

export function headingAt(piece, distance) {
  return piece.heading + distance * (piece.curvature + distance * piece.slope / 2);
}

export function onPiece(piece, distance) {
  if (!Number.isFinite(distance) || distance < 0 || distance > piece.length) {
    throw new RangeError('Distance must be within this piece.');
  }
  const half = distance / 2;
  let x = 0;
  let y = 0;
  for (const [node, weight] of quadrature) {
    const left = headingAt(piece, half * (1 - node));
    const right = headingAt(piece, half * (1 + node));
    x += weight * (Math.cos(left) + Math.cos(right));
    y += weight * (Math.sin(left) + Math.sin(right));
  }
  return { x: piece.x + half * x, y: piece.y + half * y, s: piece.start + distance,
    heading: headingAt(piece, distance), curvature: piece.curvature + distance * piece.slope, slope: piece.slope };
}

export function makeTrack(stock) {
  if (!Number.isFinite(stock.length) || stock.length <= 0 || stock.knots.length < 2 ||
      stock.knots.some(k => !Number.isFinite(k))) throw new RangeError('A track requires finite curvature marks and positive arc length.');
  const { knots, length } = stock;
  const pieces = [];
  let end = { x: 0, y: 0, heading: 0 };
  for (let index = 0; index < knots.length - 1; index++) {
    const piece = { ...end, start: index * length, length, curvature: knots[index], slope: (knots[index + 1] - knots[index]) / length };
    pieces.push(Object.freeze(piece));
    end = onPiece(piece, length);
  }
  const extrema = pieces.flatMap(piece => {
    const turning = -piece.curvature / piece.slope;
    const probe = [0, piece.length];
    if (turning > 0 && turning < piece.length) probe.push(turning);
    return probe.map(distance => Math.abs(headingAt(piece, distance)));
  });
  return Object.freeze({ pieces: Object.freeze(pieces), total: end.s, end: Object.freeze(end),
    maxHeading: Math.max(...extrema), maxSlope: Math.max(...pieces.map(piece => Math.abs(piece.slope))) });
}

export function canonicalPose(track, distance, side = 'after') {
  if (!Number.isFinite(distance) || distance < 0 || distance > track.total) throw new RangeError('Outside the track.');
  const last = track.pieces.at(-1);
  const piece = track.pieces.find(p => side === 'before' ? distance <= p.start + p.length : distance < p.start + p.length) ?? last;
  return onPiece(piece, distance - piece.start);
}

export function travelPose(track, distance, end, side = 'after') {
  if (end === 'west') return canonicalPose(track, distance, side);
  if (end !== 'east') throw new RangeError('Unknown entry end.');
  const pose = canonicalPose(track, track.total - distance, side === 'after' ? 'before' : 'after');
  let heading = (pose.heading + Math.PI) % radians;
  if (heading > Math.PI) heading -= radians;
  return { ...pose, s: distance, heading, curvature: -pose.curvature };
}

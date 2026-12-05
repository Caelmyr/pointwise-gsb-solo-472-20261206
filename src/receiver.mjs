// Receiving-station speed card checker for Easement Yard.
//
// The receiving station hands in an independent card { v0, a, limit } and the
// checker runs it against the ONE correctly completed directed original track
// (the same frozen geometry the workbench integrated).
//
// Speed is checked from  v(s)^2 = v0^2 + 2 a s  over the whole arc.
// The receiving head watches the time derivative of the SIGNED lateral
// acceleration  v^2 kappa:
//
//   d/dt (v^2 kappa) = 2 v a kappa + v^3 kappa'
//
// kappa is linear inside every original segment, so kappa' is the segment's
// own curvature slope and is discontinuous at segment joints.  Every segment is
// searched continuously for the absolute peak; each joint side is evaluated
// with its own side slope.  A peak exactly on the limit is still accepted.

export const CARD_SCHEMA = 'easement-yard/speed-card@1';

const ANGLE_EPS = 1e-12;

export function validateCard(card) {
  if (!card || typeof card !== 'object') throw new RangeError('A speed card is required.');
  const { v0, a, limit } = card;
  if (![v0, a, limit].every(Number.isFinite)) {
    throw new RangeError('Speed card needs finite v0, a and lateral-variation limit.');
  }
  if (v0 <= 0) throw new RangeError('Entry speed v0 must be positive.');
  if (limit < 0) throw new RangeError('The lateral variation limit cannot be negative.');
  return Object.freeze({ ...card, v0: Number(v0), a: Number(a), limit: Number(limit) });
}

// v(s) and the radicand of the speed law.
export function speedAt(card, s, total) {
  const radicand = card.v0 * card.v0 + 2 * card.a * s;
  if (radicand < -1e-12) return { s, radicand, v: NaN, defined: false };
  const safe = Math.max(0, radicand);
  return { s, radicand, v: Math.sqrt(safe), defined: true };
}

export function checkSpeedWholeRoute(card, total) {
  // R(s) is linear in s, so its minimum on [0, total] is at an endpoint.
  const sMin = card.a >= 0 ? 0 : total;
  const sMax = card.a >= 0 ? total : 0;
  const rMin = card.v0 * card.v0 + 2 * card.a * sMin;
  const rMax = card.v0 * card.v0 + 2 * card.a * sMax;
  const defined = rMin >= -1e-12;
  // "实有定义且保持正": the square root must be real and v strictly > 0
  // everywhere on the route (a zero-speed point is not a live train).
  const positive = defined && rMin > 1e-12;
  return Object.freeze({
    total, sMin, rMin, rMax,
    vStart: card.v0,
    vEnd: Math.sqrt(Math.max(0, card.v0 * card.v0 + 2 * card.a * total)),
    defined, positive,
    ok: defined && positive,
    reason: !defined
      ? `v(s)^2 在下限里程 s=${sMin.toFixed(3)} 处为 ${rMin.toExponential(4)} < 0，整程速度无实数定义`
      : !positive
        ? `v(s) 在 s=${sMin.toFixed(3)} 处降到 0 或以下，不能全程保持正速`
        : null,
  });
}

// Signed derivative signal f(s) = 2 v a kappa + v^3 kappa' at local distance u.
export function signalAt(piece, u, card) {
  const s = piece.start + u;
  const { v } = speedAt(card, s, Infinity);
  const kappa = piece.curvature + u * piece.slope;
  const slope = piece.slope;
  const f = 2 * card.a * v * kappa + v * v * v * slope;
  return { s, u, v, kappa, kappaPrime: slope, f, abs: Math.abs(f) };
}

// df/ds for the stationary-point search (derived analytically above).
function signalPrimeAt(piece, u, card) {
  const s = piece.start + u;
  const v = Math.sqrt(Math.max(0, card.v0 * card.v0 + 2 * card.a * s));
  const kappa = piece.curvature + u * piece.slope;
  return (2 * card.a * card.a * kappa) / v + 5 * card.a * v * piece.slope;
}

function bisect(fn, lo, hi, tol = 1e-13) {
  let flo = fn(lo);
  for (let i = 0; i < 200 && hi - lo > tol; i++) {
    const mid = (lo + hi) / 2;
    const fm = fn(mid);
    if ((flo <= 0 && fm <= 0) || (flo >= 0 && fm >= 0)) { lo = mid; flo = fm; }
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// Golden-section maximiser of |f| on a bracket.
function goldenMaxAbs(piece, card, lo, hi) {
  const gr = (Math.sqrt(5) - 1) / 2;
  let a = lo; let b = hi;
  let c = b - gr * (b - a);
  let d = a + gr * (b - a);
  let fc = Math.abs(signalAt(piece, c, card).f);
  let fd = Math.abs(signalAt(piece, d, card).f);
  for (let i = 0; i < 120 && b - a > 1e-13; i++) {
    if (fc > fd) { b = d; d = c; fd = fc; c = b - gr * (b - a); fc = Math.abs(signalAt(piece, c, card).f); }
    else { a = c; c = d; fc = fd; d = a + gr * (b - a); fd = Math.abs(signalAt(piece, d, card).f); }
  }
  const u = (a + b) / 2;
  return signalAt(piece, u, card);
}

// Continuous absolute peak inside one original segment.
export function peakOnPiece(piece, segmentIndex, card) {
  const l = piece.length;
  const candidates = [];
  const push = (u, kind) => {
    const p = signalAt(piece, u, card);
    candidates.push({ ...p, u, kind });
  };
  push(0, 'start');
  push(l, 'end');

  // 1) Analytic stationary roots of f' inside the piece.
  const scan = 4096;
  let prevU = 0;
  let prevD = signalPrimeAt(piece, 0, card);
  for (let i = 1; i <= scan; i++) {
    const u = (l * i) / scan;
    const d = signalPrimeAt(piece, u, card);
    if (Number.isFinite(prevD) && Number.isFinite(d) && prevD === 0) {
      push(prevU, 'stationary');
    } else if (Number.isFinite(prevD) && Number.isFinite(d) && prevD * d < 0) {
      const root = bisect(x => signalPrimeAt(piece, x, card), prevU, u);
      push(root, 'stationary');
    }
    prevU = u; prevD = d;
  }

  // 2) Dense grid local maxima refined by golden section (cross-check / fallback).
  const grid = 2048;
  const gridVals = [];
  for (let i = 0; i <= grid; i++) {
    const u = (l * i) / grid;
    gridVals.push({ u, a: Math.abs(signalAt(piece, u, card).f) });
  }
  for (let i = 1; i < grid; i++) {
    if (gridVals[i].a >= gridVals[i - 1].a && gridVals[i].a >= gridVals[i + 1].a) {
      const refined = goldenMaxAbs(piece, card, gridVals[i - 1].u, gridVals[i + 1].u);
      push(refined.u, 'grid-refined');
    }
  }

  let best = candidates[0];
  for (const c of candidates) if (c.abs > best.abs + 1e-15) best = c;

  // Classify where the peak sits relative to the segment joints.
  const atStart = Math.abs(best.u) <= 1e-9;
  const atEnd = Math.abs(best.u - l) <= 1e-9;
  const location = atStart ? 'segment-start' : atEnd ? 'segment-end' : 'interior';
  return Object.freeze({
    segment: segmentIndex + 1,
    startS: piece.start, endS: piece.start + l,
    length: l,
    curvatureStart: piece.curvature, curvatureEnd: piece.curvature + l * piece.slope,
    curvatureRate: piece.slope,
    peak: Object.freeze({ s: best.s, u: best.u, v: best.v, kappa: best.kappa,
      kappaPrime: best.kappaPrime, f: best.f, abs: best.abs, location }),
    candidateCount: candidates.length,
  });
}

// Every joint is evaluated on BOTH sides with that side's own curvature rate.
export function jointSides(track, card) {
  const out = [];
  const l = track.pieces[0].length;
  for (let j = 0; j <= track.pieces.length; j++) {
    const s = j * l;
    if (j > 0) {
      const left = track.pieces[j - 1];
      const p = signalAt(left, left.length, card);
      out.push(Object.freeze({ joint: j, s, side: 'left', segment: j,
        sideLabel: `第${j}段末端（接缝左侧，趋近里程 ${s.toFixed(3)}）`,
        curvatureRate: left.slope, ...p }));
    }
    if (j < track.pieces.length) {
      const right = track.pieces[j];
      const p = signalAt(right, 0, card);
      out.push(Object.freeze({ joint: j, s, side: 'right', segment: j + 1,
        sideLabel: `第${j + 1}段起始（接缝右侧，离开里程 ${s.toFixed(3)}）`,
        curvatureRate: right.slope, ...p }));
    }
  }
  return out;
}

export function evaluateCard(track, cardInput) {
  const card = validateCard(cardInput);
  const speed = checkSpeedWholeRoute(card, track.total);
  const segments = speed.ok ? track.pieces.map((piece, i) => peakOnPiece(piece, i, card)) : [];
  const seams = speed.ok ? jointSides(track, card) : [];
  let tightest = null;
  let tightestSegment = null;
  let seamMax = null;
  let maxAbs = null;
  if (speed.ok) {
    tightest = segments[0].peak;
    tightestSegment = segments[0];
    for (const seg of segments) {
      if (seg.peak.abs > tightest.abs + 1e-15) { tightest = seg.peak; tightestSegment = seg; }
    }
    seamMax = seams.reduce((m, q) => (q.abs > m.abs ? q : m), seams[0]);
    maxAbs = tightest.abs;
  }
  // Inclusive gate: a peak exactly at the limit is accepted.
  const withinLimit = speed.ok && maxAbs <= card.limit + 1e-12;
  const accepted = speed.ok && withinLimit;
  const violations = [];
  if (!speed.ok) violations.push(speed.reason);
  if (speed.ok && !withinLimit) {
    violations.push(`最紧处 |2vaκ+v³κ′| = ${maxAbs.toFixed(6)} 超过工位横向变化上限 ${card.limit.toFixed(6)}（超出 ${(maxAbs - card.limit).toFixed(6)}）`);
  }
  const knots = [track.pieces[0].curvature,
    ...track.pieces.map(p => p.curvature + p.length * p.slope)];
  return Object.freeze({
    schema: CARD_SCHEMA,
    card,
    track: Object.freeze({ total: track.total, pieceCount: track.pieces.length,
      lengths: track.pieces.map(p => p.length), slopes: track.pieces.map(p => p.slope), knots }),
    speed,
    segments: Object.freeze(segments),
    seams: Object.freeze(seams),
    tightest: tightest ? Object.freeze({ ...tightest, segment: tightestSegment.segment,
      range: [tightestSegment.startS, tightestSegment.endS],
      seamSide: describeTightestSeam(tightest, tightestSegment, seams) }) : null,
    seamMax: seamMax ? Object.freeze(seamMax) : null,
    maxAbs,
    limit: card.limit,
    withinLimit,
    accepted,
    verdict: accepted ? 'accept' : 'reject',
    verdictText: accepted ? '接收' : '退件',
    violations: Object.freeze(violations),
  });
}

function describeTightestSeam(peak, seg, seams) {
  if (peak.location === 'segment-start') {
    const q = seams.find(q => q.segment === seg.segment && q.s === seg.startS && q.side === 'right');
    if (seg.segment === 1) return '西端入口终站侧（第1段起点，s=0，只有本段 κ′）';
    return `接缝 s=${peak.s.toFixed(3)} 的右侧（第${seg.segment}段起始侧，κ′=${seg.curvatureRate.toFixed(6)}）` +
      (q ? `；同缝左侧第${seg.segment - 1}段 κ′=${seams.find(x => x.joint === seg.segment - 1 && x.side === 'left')?.curvatureRate.toFixed(6)}` : '');
  }
  if (peak.location === 'segment-end') {
    if (seg.segment === 4) return `东端出轨终站侧（第4段末端，s=${peak.s.toFixed(3)}，只有本段 κ′=${seg.curvatureRate.toFixed(6)}）`;
    return `接缝 s=${peak.s.toFixed(3)} 的左侧（第${seg.segment}段末端侧，κ′=${seg.curvatureRate.toFixed(6)}）`;
  }
  return `第${seg.segment}段内部连续峰（s=${peak.s.toFixed(3)}，u=${peak.u.toFixed(3)}）`;
}

// The explicit empty reading: no card has been handed in, so there is no
// verdict at all — never a reused previous card result.
export function emptyReading() {
  return Object.freeze({ state: 'pending', label: '待补', verdict: null,
    message: '接收站尚未交来独立速度卡（v0、整段恒定 a、工位横向变化上限）；本读数为待补，不沿用任何前卡判定。' });
}

// Human-readable one-line summary used by reports and the page.
export function summarize(result) {
  const base = `卡片 v0=${result.card.v0}, a=${result.card.a}, 上限=${result.card.limit}：` +
    `速度${result.speed.ok ? '全程有定义且为正' : '不合规'}（v末=${Number.isFinite(result.speed.vEnd) ? result.speed.vEnd.toFixed(4) : 'NaN'}）`;
  if (!result.tightest) return `${base}；${result.violations.join('；')}；判定：${result.verdictText}`;
  const t = result.tightest;
  return `${base}；` +
    `全程最大 |2vaκ+v³κ′|=${result.maxAbs.toFixed(6)}，最紧为第${t.segment}段 ` +
    `s=${t.s.toFixed(4)}（${t.location}），${t.seamSide}；` +
    `判定：${result.verdictText}（上限 ${result.limit}，含等号可收）`;
}

export { ANGLE_EPS };

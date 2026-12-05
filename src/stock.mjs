const lengths = Object.freeze([2, 3, 4]);
const peaks = Object.freeze([.05, .08, .09, .18, .19, .2, .21]);
const survey = Object.freeze({name: 'survey', length: 2, knots: Object.freeze([0, .18, .05, .08, 0])});

export const choices = Object.freeze({ lengths, peaks });
export const gate = Object.freeze({ lowOffset: 1.45, highOffset: 1.62, maxHeading: .42, maxSlope: .1 });
export const ends = Object.freeze(['west', 'east']);

export function setup({ name, length = 2, peak = .19, end = 'west' }) {
  if (!ends.includes(end)) throw new RangeError('Choose a marked entry end.');
  if (name === 'survey') return Object.freeze({ name, length: survey.length, peak: .19, end });
  if (name !== 'lane') throw new RangeError('Choose a yard track.');
  if (!lengths.includes(length) || !peaks.includes(peak)) throw new RangeError('Choose a marked length and curvature.');
  return Object.freeze({ name, length, peak, end });
}

export function stockOf(controls) {
  const selected = setup(controls);
  if (selected.name === 'survey') return survey;
  const { length, peak, name } = selected;
  return Object.freeze({ name, length, knots: Object.freeze([0, peak, 0, -peak, 0]) });
}

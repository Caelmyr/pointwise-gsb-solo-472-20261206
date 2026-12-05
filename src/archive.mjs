import { advance, setOut } from './travel.mjs';

const schema = 'easement-yard/run@1';

export function saveRun(state) {
  return JSON.stringify({ schema, controls: state.controls, moves: Array(state.station).fill('station') });
}

export function openRun(text) {
  if (typeof text !== 'string' || text.length > 20000) throw new RangeError('Run file is too large.');
  const saved = JSON.parse(text);
  if (saved?.schema !== schema || !Array.isArray(saved.moves) || saved.moves.length > 4 ||
      saved.moves.some(move => move !== 'station')) throw new Error('Invalid yard run.');
  if (typeof saved.controls !== 'object' || !saved.controls ||
      !['name', 'length', 'peak', 'end'].every(key => Object.hasOwn(saved.controls, key))) throw new Error('Missing actual track controls.');
  return saved.moves.reduce(advance, setOut(saved.controls));
}

import { choices, gate } from './stock.mjs';
import { canonicalPose } from './geometry.mjs';
import { openRun, saveRun } from './archive.mjs';
import { plateTrace, stationCsv } from './records.mjs';
import { initialControls, operate, panel } from './panel.mjs';

const el = id => document.getElementById(id);
const controls = () => ({ name: el('track').value, end: el('entry').value,
  length: Number(el('segment').value), peak: Number(el('bend').value) });
let state = operate(null, { type: 'set', controls: initialControls });

for (const [id, values] of [['segment', choices.lengths], ['bend', choices.peaks]]) {
  for (const value of values) el(id).add(new Option(String(value), String(value)));
}

function mark(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function draw(canvas, reading, mode) {
  const ctx = canvas.getContext('2d');
  const { track, pose } = reading;
  const sx = x => 36 + x * 30;
  const sy = y => 203 - y * 32;
  function line(a, b, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(sx(a[0]), sy(a[1]));
    ctx.lineTo(sx(b[0]), sy(b[1]));
    ctx.stroke();
  }
  function trace(points, color, width) {
    const [first, ...rest] = points;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx(first.x), sy(first.y));
    for (const point of rest) ctx.lineTo(sx(point.x), sy(point.y));
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#f4f2e7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = '10px monospace';
  ctx.fillStyle = '#64766a';
  for (let x = 0; x <= 17; x++) {
    line([x, -.25], [x, 5.4], '#e1e1d2');
    if (x % 2 === 0) ctx.fillText(String(x), sx(x) - 4, sy(-.72));
  }
  for (let y = 0; y <= 5; y++) {
    line([-.25, y], [17.15, y], '#e1e1d2');
    ctx.fillText(String(y), sx(-.68), sy(y) + 4);
  }
  if (reading.controls.name === 'lane') {
    ctx.fillStyle = '#b9683155';
    ctx.fillRect(sx(0), sy(gate.highOffset), sx(17) - sx(0), sy(gate.lowOffset) - sy(gate.highOffset));
  }
  line([0, 0], [17, 0], '#b2bbae');
  trace(plateTrace(reading, 'survey'), '#65766d', 4);
  for (const distance of [0, ...track.pieces.map(piece => piece.start + piece.length)]) {
    const p = canonicalPose(track, distance);
    mark(ctx, sx(p.x), sy(p.y), 4, '#394e45');
  }
  if (mode === 'run') {
    trace(plateTrace(reading, 'run'), '#217859', 4);
    for (const p of reading.probes) mark(ctx, sx(p.x), sy(p.y), 4, '#28795c');
    const tip = [pose.x + .75 * Math.cos(pose.heading), pose.y + .75 * Math.sin(pose.heading)];
    line([pose.x, pose.y], tip, '#b34f29', 3);
    mark(ctx, sx(pose.x), sy(pose.y), 6, '#b34f29');
    mark(ctx, sx(tip[0]), sy(tip[1]), 3, '#b34f29');
  }
}

function syncControls() {
  const { name, end, length, peak } = state.controls;
  el('track').value = name;
  el('entry').value = end;
  el('segment').value = String(length);
  el('bend').value = String(peak);
  toggleFields();
}

function toggleFields() {
  const disabled = el('track').value === 'survey';
  el('segment').disabled = disabled;
  el('bend').disabled = disabled;
}

function render() {
  const current = panel(state);
  draw(el('plot'), current.reading, el('view').value);
  for (const [id, value] of Object.entries(current.display)) el(id).textContent = value;
  el('step').disabled = current.finished;
  el('gate').value = current.status;
}

function download(payload, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(payload);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

el('track').addEventListener('change', toggleFields);
el('view').addEventListener('change', render);
el('set').addEventListener('click', () => {
  state = operate(state, { type: 'set', controls: controls() });
  el('status').textContent = '';
  render();
});
el('step').addEventListener('click', () => {
  state = operate(state, { type: 'step' });
  render();
});
for (const mode of ['survey', 'run']) el(`${mode}-png`).addEventListener('click', () => {
  const canvas = el('export');
  const { reading } = panel(state);
  draw(canvas, reading, mode);
  const filename = `${reading.controls.name}-${mode}.png`;
  canvas.toBlob(blob => { if (blob) download(blob, filename); }, 'image/png');
});
el('csv').addEventListener('click', () => download(new Blob([stationCsv(panel(state).reading)], { type: 'text/csv' }), 'stations.csv'));
el('save').addEventListener('click', () => download(new Blob([saveRun(state)], { type: 'application/json' }), 'yard-run.json'));
el('open').addEventListener('change', async event => {
  const input = event.currentTarget;
  try {
    if (!input.files.length) return;
    state = openRun(await input.files[0].text());
    syncControls();
    render();
    el('status').textContent = 'Run opened.';
  } catch {
    el('status').textContent = 'Could not open that run.';
  } finally {
    input.value = '';
  }
});
syncControls();
render();

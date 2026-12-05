// DOM glue for receiver.html.  All mathematics lives in src/receiver.mjs so the
// page, the CLI analysis and node tests share one implementation.
import { stockOf } from './stock.mjs';
import { makeTrack } from './geometry.mjs';
import { evaluateCard, emptyReading } from './receiver.mjs';

const el = id => document.getElementById(id);

// The one correctly completed directed original track adopted by the sheet:
// lane change, west entry, segment length 2, peak curvature .19.
const TRACK = makeTrack(stockOf({ name: 'lane', length: 2, peak: 0.19, end: 'west' }));

const f6 = v => (Number.isFinite(v) ? v.toFixed(6) : '—');
const f4 = v => (Number.isFinite(v) ? v.toFixed(4) : '—');

function pendingHtml() {
  const empty = emptyReading();
  return `
    <div class="verdict-banner pending" data-reading-state="pending">待补</div>
    <p class="muted">${empty.message}</p>
    <div class="callout">当前没有已提交的速度卡，因此<strong>没有接收/退件判定</strong>；
    即使上一张卡刚核验过，换空后也不沿用其结论。请填写 v0、a、上限并提交，或载入接收站交来的卡 JSON。</div>`;
}

function segmentTable(r) {
  const rows = r.segments.map(s => {
    const p = s.peak;
    return `<tr><td>第 ${s.segment} 段</td><td>[${f4(s.startS)}, ${f4(s.endS)}]</td>
      <td>${f6(s.curvatureRate)}</td><td><strong>${f6(p.abs)}</strong></td>
      <td>${f4(p.s)}</td><td>${p.location === 'interior' ? '段内' : p.location === 'segment-start' ? '段首/接缝右' : '段末/接缝左'}</td></tr>`;
  }).join('');
  return `<table class="data"><thead><tr><th>段</th><th>里程区间 s</th><th>本段 κ′</th>
    <th>段内连续峰 |f|</th><th>峰里程 s</th><th>峰位置</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function seamTable(r) {
  const rows = r.seams.map(q => `<tr><td>${f4(q.s)}</td>
    <td>${q.side === 'left' ? '左（趋近侧）' : '右（离开侧）'}</td>
    <td>第${q.segment}段</td><td>${f6(q.curvatureRate)}</td>
    <td>${f6(q.f)}</td><td><strong>${f6(q.abs)}</strong></td></tr>`).join('');
  return `<table class="data"><thead><tr><th>接缝里程</th><th>侧</th><th>所属段</th>
    <th>该侧 κ′</th><th>有号 f</th><th>|f|</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function resultHtml(r) {
  const t = r.tightest;
  const banner = r.accepted
    ? `<div class="verdict-banner accept" data-reading-state="result"><span class="tag ok">接收</span>
        卡片 ${r.card.cardId ? escapeHtml(r.card.cardId) : '（手填卡）'} 通过：速度全程有定义且为正，全段连续峰与接缝两侧均 ≤ 上限 ${f6(r.limit)}</div>`
    : `<div class="verdict-banner reject" data-reading-state="result"><span class="tag no">退件</span>
        卡片 ${r.card.cardId ? escapeHtml(r.card.cardId) : '（手填卡）'} 不予接收</div>`;
  const speed = r.speed;
  const tightest = t ? `
    <div class="callout ${r.accepted ? 'good' : 'bad'}">
      <strong>实际最紧处：</strong>第 <strong>${t.segment}</strong> 段（里程区间 [${f4(t.range[0])}, ${f4(t.range[1])}]），
      里程 <strong>s = ${f6(t.s)}</strong>，位置类型 ${t.location}；${escapeHtml(t.seamSide)}。<br>
      实值：|2vaκ+v³κ′| = <strong>${f6(t.abs)}</strong>（有号 f = ${f6(t.f)}，v = ${f6(t.v)}，κ = ${f6(t.kappa)}，κ′ = ${f6(t.kappaPrime)}）；
      上限 ${f6(r.limit)}，含等号可收。
    </div>` : '';
  const violations = r.violations.length
    ? `<div class="callout bad"><strong>退件理由：</strong><ul style="margin:6px 0 0 18px">${r.violations.map(v => `<li>${escapeHtml(v)}</li>`).join('')}</ul></div>`
    : `<div class="callout good">速度律复核：R(s) 最小 ${f6(speed.rMin)} ≥ 0，v(0)=${f6(speed.vStart)}，v(末)=${f6(speed.vEnd)}，整程实数定义且严格为正。</div>`;
  return `${banner}${violations}${tightest}
    <h3>各段连续绝对峰</h3>${segmentTable(r)}
    <h3>接缝两边（各查自己的曲率变化率）</h3>${seamTable(r)}`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderPending() {
  el('reading').innerHTML = pendingHtml();
}

function renderCard(card) {
  el('form-error').hidden = true;
  let result;
  try {
    result = evaluateCard(TRACK, card);
  } catch (err) {
    const box = el('form-error');
    box.textContent = `卡片无效：${err.message}`;
    box.hidden = false;
    return;
  }
  el('reading').innerHTML = resultHtml(result);
  el('reading').querySelector('.verdict-banner')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function readFormCard() {
  return {
    cardId: 'MANUAL-' + new Date().toISOString().slice(11, 19).replace(/:/g, ''),
    station: '页面手填速度卡',
    v0: Number(el('v0').value),
    a: Number(el('a').value),
    limit: Number(el('limit').value),
  };
}

el('card-form').addEventListener('submit', event => {
  event.preventDefault();
  renderCard(readFormCard());
});

el('clear-card').addEventListener('click', () => {
  el('card-file').value = '';
  el('form-error').hidden = true;
  renderPending();
});

el('card-file').addEventListener('change', async event => {
  const input = event.currentTarget;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const card = JSON.parse(await file.text());
    if (Number.isFinite(card.v0)) el('v0').value = card.v0;
    if (Number.isFinite(card.a)) el('a').value = card.a;
    if (Number.isFinite(card.limit)) el('limit').value = card.limit;
    renderCard(card);
  } catch (err) {
    const box = el('form-error');
    box.textContent = `速度卡 JSON 无法读取：${err.message}`;
    box.hidden = false;
  } finally {
    input.value = '';
  }
});

// Ledger: the two required real cards, recomputed live with the same module.
const LEDGER_CARDS = [
  { cardId: 'RX-472-A0', v0: 1.5, a: 0, limit: 0.5, note: '实卡一：a=0，应接' },
  { cardId: 'RX-472-AP08', v0: 1.5, a: 0.08, limit: 0.5, note: '实卡二：a=+.08，应退' },
];
el('ledger').innerHTML = LEDGER_CARDS.map(card => {
  const r = evaluateCard(TRACK, card);
  const t = r.tightest;
  return `<article class="cardblock" style="margin:0">
    <div class="bar" style="justify-content:space-between"><strong>${card.cardId}</strong>
      <span class="tag ${r.accepted ? 'ok' : 'no'}">${r.verdictText}</span></div>
    <p class="muted" style="margin:8px 0">${card.note}；v0=${card.v0}，a=${card.a}，上限=${card.limit}</p>
    <dl class="kv">
      <dt>最大信号值</dt><dd>${f6(r.maxAbs)}</dd>
      <dt>最紧位置</dt><dd>第${t.segment}段 s=${f4(t.s)}（${t.location}）</dd>
      <dt>速度末值</dt><dd>${f6(r.speed.vEnd)}</dd>
    </dl>
    <p class="muted">${escapeHtml(r.tightest.seamSide)}</p>
  </article>`;
}).join('');

renderPending();

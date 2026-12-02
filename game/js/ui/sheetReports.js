// Day report (what the night did) and the Grand Bloom Festival summary (the campaign ending).

import { SPECIES } from '../sim/species.js';
import { continueGarden } from '../sim/game.js';
import { weatherIcon, icon } from './icons.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const name = (id) => esc(SPECIES[id]?.name ?? id);
const EVENT_TEXT = { frost: 'was nipped by frost', waterlog: 'sat in waterlogged soil', pests: 'was attacked by pests' };

export function day(G, r) {
  const s = G.state, w = r.weather;
  const lines = [];
  for (const x of r.ripened) lines.push(`<li class="up">${name(x.sp)} is ripe and ready to harvest.</li>`);
  for (const x of r.died) lines.push(`<li class="down">${name(x.sp)} died (${esc(x.cause)}).</li>`);
  for (const x of r.events.slice(0, 5)) lines.push(`<li class="down">${name(x.sp)} ${EVENT_TEXT[x.kind] ?? x.kind}.</li>`);
  for (const e of r.pests.slice(0, 4)) lines.push(e.kind === 'pest' ? `<li class="down">Aphids found on ${name(e.sp)}.</li>` : `<li class="up">${name(e.sp)} is pest-free${e.byLadybug ? ' thanks to ladybugs' : ''}.</li>`);
  const t = r.tomorrow;
  return {
    title: `Day ${r.day} report`, sub: `${w.label}, ${w.temp.toFixed(0)}°C`,
    body: `<div class="grid g2"><div class="card"><h3>${icon(weatherIcon(w), 22)} Overnight</h3>
      <dl class="kv"><dt>Rain</dt><dd>${Math.round(w.rain * 100)}%</dd><dt>Bees flying</dt><dd>${r.bees}</dd><dt>Water used</dt><dd>${r.water.toFixed(1)} from the reservoir</dd><dt>Reservoir</dt><dd>${Math.round(s.reservoir.level)} / ${s.reservoir.cap}</dd></dl></div>
      <div class="card"><h3>What changed</h3><ul class="rows" style="display:block">${lines.join('') || '<li class="muted">A quiet night.</li>'}</ul></div></div>
      <div class="card" style="margin-top:12px"><h3>Tomorrow <span class="tag good">exact</span></h3><p>${icon(weatherIcon(t), 22)} ${esc(t.label)}, ${t.temp.toFixed(0)}°C, night ${t.nightMin.toFixed(0)}°C${t.frost ? ' <span class="tag bad">frost</span>' : ''}</p></div>
      <p style="margin-top:12px"><button class="btn" data-act="close">Start day ${s.day}</button></p>`,
  };
}

export function festival(G) {
  const f = G.state.festival, s = G.state;
  const cats = f.cats.map((c) => `<div class="fit" style="grid-template-columns:140px 1fr 48px"><span>${esc(c.label)}</span><div class="meter"><i style="width:${Math.round(c.value * 100)}%;background:var(--forest-2)"></i></div><b>${Math.round(c.value * 100)}</b></div><div class="small muted" style="margin:-2px 0 6px 148px">${esc(c.text)}</div>`).join('');
  return {
    title: 'Grand Bloom Festival', sub: 'The judges walk the terraces',
    body: `<div style="text-align:center"><h2 class="big-title">${esc(f.title)}</h2><div class="stars">${'★'.repeat(f.stars)}<span style="opacity:.25">${'★'.repeat(3 - f.stars)}</span></div></div>
      <div class="grid g2" style="margin-top:10px"><div>${cats}</div><div class="card"><h3>A year in the garden</h3><dl class="kv"><dt>Planted</dt><dd>${s.stats.planted}</dd><dt>Harvested</dt><dd>${s.stats.harvested}</dd><dt>Orders delivered</dt><dd>${s.stats.deliveries}</dd><dt>Coins earned</dt><dd>${s.stats.earned}</dd><dt>Plants lost</dt><dd>${s.stats.died}</dd><dt>Reputation</dt><dd>${s.rep}</dd></dl></div></div>
      <p style="margin-top:12px"><button class="btn" data-act="continue">Keep gardening</button> <button class="btn alt" data-act="restart">Start a new garden</button></p>`,
  };
}

export const reportActions = {
  continue: (G, a, { close }) => { continueGarden(G.state); close(); return false; },
  restart: () => { location.search = ''; location.reload(); return false; },
};

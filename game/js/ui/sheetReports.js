// Day report (what the night did) and the Grand Bloom Festival summary (the campaign ending).

import { SPECIES } from '../sim/species.js';
import { continueGarden } from '../sim/game.js';
import { headline } from '../sim/advice.js';
import { weatherIcon, icon } from './icons.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const name = (id) => esc(SPECIES[id]?.name ?? id);
const EVENT_TEXT = { frost: 'was nipped by frost', waterlog: 'sat in waterlogged soil', pests: 'was attacked by pests' };

export function day(G, r) {
  const s = G.state, w = r.weather, t = r.tomorrow, so = r.soil;
  const pic = (sp, p) => `<img class="pic" alt="" src="${G.portraits.portrait(sp, p, 0)}">`;
  // plants that moved to a new stage tonight: the same plant before and after, drawn by the game's own plant models
  const grew = r.grown.filter((g) => !r.ripened.some((x) => x.tile === g.tile)).slice(0, 2).concat(r.ripened.slice(0, 2).map((x) => r.grown.find((g) => g.tile === x.tile) ?? { sp: x.sp, from: 'Growing', to: 'Ripe', pFrom: 0.9, pTo: 1 })).slice(0, 4);
  const grewHtml = grew.length
    ? grew.map((g) => `<div class="gstep">${pic(g.sp, g.pFrom)}<i>→</i>${pic(g.sp, g.pTo)}<span><b>${name(g.sp)}</b><br>${esc(g.from)} → ${esc(g.to)}</span></div>`).join('')
    : '<p class="muted small">No plant changed stage tonight.</p>';
  const more = r.grown.length - grew.length;
  const bars = (k) => `<div class="sb"><span>${k}</span><b>${so[k.toLowerCase()].before}</b><i>→</i><b class="${k.toLowerCase()}">${so[k.toLowerCase()].after}</b></div>`;
  const avg = (v) => (so.n ? Math.round((v / so.n) * 100) + '%' : '-');
  // identical lines collapse into one with a count ("Cabbage died (heat) x2")
  const group = (lines) => { const m = new Map(); for (const l of lines) m.set(l, (m.get(l) ?? 0) + 1); return [...m].slice(0, 5).map(([l, n]) => (n > 1 ? l.replace('</li>', ` ×${n}</li>`) : l)).join(''); };
  const hurt = r.hurt.slice(0, 40).map((x) => `<li class="down">${name(x.sp)} lost health</li>`);
  const rec = r.recovered.slice(0, 40).map((x) => `<li class="up">${name(x.sp)} recovered</li>`);
  const lost = r.died.slice(0, 40).map((x) => `<li class="down">${name(x.sp)} died (${esc(x.cause)})</li>`);
  const events = r.events.slice(0, 40).map((x) => `<li class="down">${name(x.sp)} ${EVENT_TEXT[x.kind] ?? x.kind}</li>`);
  const pests = r.pests.slice(0, 40).map((e) => (e.kind === 'pest' ? `<li class="down">Aphids found on ${name(e.sp)}</li>` : `<li class="up">${name(e.sp)} is pest-free${e.byLadybug ? ' thanks to ladybugs' : ''}</li>`));
  const advice = headline(s, G.micro);
  const next = [...new Set(r.harvestable.map((h) => SPECIES[h.sp].name))].slice(0, 4);
  return {
    title: `Day ${r.day} ends`, sub: `${w.label}, ${w.temp.toFixed(0)}°C`,
    body: `<div class="night">
      <section class="card"><h3>${icon('leaf', 18)} Growth overnight</h3><div class="gsteps">${grewHtml}</div>${more > 0 ? `<p class="small muted">and ${more} more changed stage</p>` : ''}</section>
      <section class="card"><h3>${icon(weatherIcon(w), 18)} Water</h3>
        <dl class="kv"><dt>Rain</dt><dd>${Math.round(w.rain * 100)}%</dd><dt>Reservoir used</dt><dd>${r.water.toFixed(1)} → ${Math.round(s.reservoir.level)} left</dd><dt>Surface soil</dt><dd>${avg(so.surfaceBefore)} → ${avg(so.surfaceAfter)}</dd><dt>Deep soil</dt><dd>${avg(so.deepBefore)} → ${avg(so.deepAfter)}</dd></dl>
        <div class="sbs"><small>Planted beds against their crop's ideal moisture, evening → morning</small>${bars('Dry')}${bars('Ideal')}${bars('Wet')}</div></section>
      <section class="card"><h3>Garden health</h3><ul class="rows" style="display:block">${group([...lost, ...hurt, ...events, ...pests, ...rec]) || '<li class="muted">A quiet night: nothing was lost or hurt.</li>'}</ul></section>
      <section class="card"><h3>Today's money</h3><dl class="kv"><dt>Net today</dt><dd>${r.income >= 0 ? '+' : ''}${r.income} coins</dd><dt>Picked</dt><dd>${r.picked} crops</dd><dt>Orders filled</dt><dd>${r.orders}</dd><dt>Purse</dt><dd>${s.money}</dd></dl></section>
    </div>
    <div class="card tomorrow ${advice.kind}"><h3>Tomorrow ${t.estimate ? '' : '<span class="tag good">exact</span>'}</h3><p>${icon(weatherIcon(t), 22)} ${esc(t.label)}, ${t.temp.toFixed(0)}°C, night ${t.nightMin.toFixed(0)}°C${t.frost ? ' <span class="tag bad">frost</span>' : ''}</p>
      <p class="adv"><b>${esc(advice.text)}</b>${next.length ? `<br><span class="small">Ripe now: ${esc(next.join(', '))}</span>` : ''}</p></div>
    <p style="margin-top:10px"><button class="btn" data-act="close">Start day ${s.day}</button></p>`,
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

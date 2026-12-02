// Garden Calendar: the whole year at a glance. Weather for past days is what happened, tomorrow is exact (the sim rolls it),
// later days are labelled estimates. Crop and order markers come from the real state and a cloned fast-forward (forecast()).

import { SEASONS, SEASON_DAYS, YEAR_DAYS, seasonOf, forecastFor, weatherOf } from '../sim/weather.js';
import { SPECIES } from '../sim/species.js';
import { forecast, openOrders, FESTIVAL_DAY } from '../sim/game.js';
import { plan } from '../sim/irrigation.js';
import { icon, weatherIcon } from './icons.js';
import { harvestCount } from '../sim/garden.js';
import { advice } from './sheetAdvice.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function weekOutlook(G) {
  const s = G.state, out = [];
  for (let k = 1; k <= 7 && s.day + k <= YEAR_DAYS; k++) out.push(forecastFor(s.seed, s.day, k));
  return out;
}

function hazards(week) {
  const list = [];
  for (const w of week) {
    const d = w.day;
    if (w.frost) list.push(`Day ${d}: frost${w.estimate ? ' possible' : ''}, night ${w.nightMin.toFixed(0)}°C. Cover tender crops or use the greenhouse.`);
    else if (w.event === 'heatwave') list.push(`Day ${d}: heatwave. Beds dry fast, so water early and mulch.`);
    else if (w.event === 'drought') list.push(`Day ${d}: dry spell. The reservoir recharges slowly.`);
    else if (w.event === 'storm') list.push(`Day ${d}: storm. Rain will water beds, but waterlogging is possible.`);
  }
  return list.slice(0, 4);
}

function irrigationTips(G) {
  const s = G.state, p = plan(s), tips = [];
  const thirsty = Object.entries(s.plants).filter(([i, pl]) => s.tiles[i].m < SPECIES[pl.sp].moist[0] + 0.08 && !p.delivered.get(+i));
  if (thirsty.length) tips.push(`${thirsty.length} planted bed${thirsty.length > 1 ? 's are' : ' is'} dry and no open channel reaches ${thirsty.length > 1 ? 'them' : 'it'}. Water by hand or open a gate.`);
  if (s.reservoir.level < 25) tips.push(`The reservoir is low (${Math.round(s.reservoir.level)}). Close gates that feed empty beds.`);
  if (!tips.length) tips.push('Irrigation covers every planted bed today.');
  return tips;
}

export function calendar(G) {
  const s = G.state, week = weekOutlook(G), fc = forecast(s, 8);
  const due = new Map(); for (const o of openOrders(s)) due.set(o.due, (due.get(o.due) ?? []).concat(o));
  const seasons = SEASONS.map((name, si) => {
    const cells = Array.from({ length: SEASON_DAYS }, (_, k) => {
      const d = si * SEASON_DAYS + k + 1;
      const ahead = d - s.day, w = d < s.day ? weatherOf(s.seed, d) : forecastFor(s.seed, s.day, Math.max(1, ahead));
      const cls = ['cal-cell', d < s.day ? 'past' : '', d === s.day ? 'today' : '', ahead > 1 ? 'est' : ''].join(' ');
      const title = `Day ${d}: ${w.label}, ${w.temp.toFixed(0)}°C${ahead > 1 ? ' (estimate)' : ''}${due.has(d) ? '. Order due: ' + due.get(d).map((o) => o.item).join(', ') : ''}`;
      return `<div class="${cls}" title="${esc(title)}"><b>${d}</b>${icon(weatherIcon(w), 20)}<div class="tt">${w.temp.toFixed(0)}°</div>${due.has(d) ? '<i class="due"></i>' : ''}${d === FESTIVAL_DAY ? '<span class="fest">★</span>' : ''}</div>`;
    }).join('');
    return `<div class="cal-season"><h4>${name}${si === seasonOf(s.day) ? ' · now' : ''}</h4><div class="cal-row">${cells}</div></div>`;
  }).join('');
  const ripe = Object.values(fc.ripe).sort((a, b) => a.inDays - b.inDays).slice(0, 8);
  const ripeHtml = ripe.length ? `<table class="t">${ripe.map((r) => `<tr><td>${esc(SPECIES[r.sp].name)}</td><td>about ${r.inDays} day${r.inDays > 1 ? 's' : ''}</td></tr>`).join('')}</table>` : '<p class="muted small">Nothing will ripen within the next 8 days.</p>';
  const ord = openOrders(s).map((o) => `<tr><td>${esc(o.who)}</td><td>${o.qty} ${esc(SPECIES[o.item].name)}</td><td>day ${o.due}</td><td>${harvestCount(s, o.item)}/${o.qty}</td></tr>`).join('') || '<tr><td class="muted">No open orders.</td></tr>';
  const hz = hazards(week);
  return {
    title: 'Garden Calendar', sub: 'Dashed days are estimates; tomorrow is exact.',
    body: `<div class="grid g2" style="grid-template-columns:1.7fr 1fr"><div>${seasons}</div><div class="grid">
      <div class="card"><h3>Advice <span class="tag">today</span></h3><ul class="rows">${advice(s).map((a) => `<li class="adv"><b>${esc(a.h)}</b> ${esc(a.t)}</li>`).join('')}</ul></div>
      <div class="card"><h3>Ripening soon <span class="tag">forecast</span></h3>${ripeHtml}</div>
      <div class="card"><h3>Orders</h3><table class="t">${ord}</table></div>
      <div class="card"><h3>Hazards ahead</h3>${hz.length ? `<ul class="rows">${hz.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : '<p class="muted small">No hazards expected this week.</p>'}</div>
      <div class="card"><h3>Irrigation</h3><ul class="rows">${irrigationTips(G).map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div></div></div>`,
  };
}

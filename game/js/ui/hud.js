// The compact permanent HUD (season almanac, purse, objective, dock) and the contextual hover card.
// Everything is rendered from simulation state; clicks are delegated back to the controller.

import { seedPacket, produce } from './itemIcons.js';
import * as THREE from 'three';
import { SPECIES, SPECIES_IDS, stageOf } from '../sim/species.js';
import { SEASONS, SEASON_DAYS, YEAR_DAYS, seasonOf, dayInSeason, weatherOf, forecastFor } from '../sim/weather.js';
import { CAUSE_TEXT, conditions } from '../sim/growth.js';
import { ROOT } from '../sim/species.js';
import { tomorrowSoil } from '../sim/game.js';
import { ENERGY_MAX, harvestCount, harvestQuality } from '../sim/garden.js';
import { openOrders, shownDay } from '../sim/game.js';
import { FESTIVAL_DAY } from '../sim/game.js';
import { TOOLS } from '../controller.js';
import { icon, weatherIcon } from './icons.js';
import { xyOf, KIND } from '../sim/layout.js';
import { plan } from '../sim/irrigation.js';
import { headline } from '../sim/advice.js';
import { seasonStrip } from './seasonStrip.js';
import { orderBoard } from './orderBoard.js';
import { cropCard } from './cropCard.js';
import { soilSection } from './soilSection.js';

const $ = (id) => document.getElementById(id);
const pct = (v) => Math.round(v * 100);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const meter = (v, cls = '') => `<span class="meter ${cls}"><i style="width:${Math.max(0, Math.min(100, pct(v)))}%"></i></span>`;
export const fitClass = (v) => (v > 0.75 ? 'good' : v > 0.45 ? 'ok' : 'bad');

export function createHud(G) {
  const els = { section: $('section'), strip: $('strip'), orders: $('orders'), almanac: $('almanac'), purse: $('purse'), objective: $('objective'), menu: $('menu'), tip: $('tip'), banner: $('banner'), toasts: $('toasts'), tools: $('tools'), seeds: $('seeds'), basket: $('basket') };

  function objectiveText(s) {
    const planted = Object.keys(s.plants).length;
    if (s.status === 'won') return { head: 'The Grand Bloom Festival', body: `${s.festival.title}: ${s.festival.stars} of 3 stars` };
    const order = openOrders(s).sort((a, b) => a.due - b.due)[0];
    if (!planted && !Object.keys(s.harvest).length) return { head: 'Wake the garden', body: 'Dig a bed (2), sow a seed (3), then water it (4).' };
    const h = headline(s, G.micro);
    return { head: { frost: 'Frost warning', harvest: 'Harvest time', water: 'Water today', order: 'An order is due', rain: 'Rain will help', calm: 'Steady day' }[h.kind], body: h.text, kind: h.kind };
  }

  function renderAlmanac(s) {
    const day = shownDay(s), w = G.weather, tmr = forecastFor(s.seed, day, 1);
    els.almanac.innerHTML = `
      <div class="al-weather">${icon(weatherIcon(w), 30)}<span><b>${w.label}</b> ${Math.round(w.temp)}°C<br>night ${Math.round(w.nightMin)}°C</span></div>
      <div class="al-next">${icon(weatherIcon(tmr), 20)} Tomorrow: ${tmr.label}, ${Math.round(tmr.temp)}°C${tmr.estimate ? ' <em>(estimate)</em>' : ''}</div>`;
    els.strip.innerHTML = seasonStrip(s);
    els.orders.innerHTML = orderBoard(s);
  }

  function renderPurse(s) {
    const can = s.can, res = s.reservoir;
    const pips = Array.from({ length: can.cap }, (_, k) => `<i class="${k < Math.round(can.water) ? 'on' : ''}"></i>`).join('');
    els.purse.innerHTML = `
      <div class="pu-row"><span class="pu-money">${icon('coin', 22)}<b>${s.money}</b></span><span class="pu-rep" title="Reputation">${icon('leaf', 20)}<b>${s.rep}</b></span></div>
      <div class="pu-row" title="Energy resets each morning"><span>${icon('bolt', 18)}Energy</span>${meter(s.energy / ENERGY_MAX, 'energy')}<b>${Math.round(s.energy)}</b></div>
      <div class="pu-row" title="Watering can"><span>${icon('water', 18)}Can</span><span class="pips-can">${pips}</span></div>
      <div class="pu-row" title="Reservoir level"><span>${icon('flow', 18)}Reservoir</span>${meter(res.level / res.cap, 'water')}<b>${Math.round(res.level)}</b></div>`;
  }

  function renderObjective(s) {
    const o = objectiveText(s);
    els.objective.className = 'paper ' + (o.kind ?? ''); els.objective.innerHTML = `<b>${esc(o.head)}</b><span>${esc(o.body)}</span>`;
  }

  function renderMenu() {
    document.getElementById('legend').hidden = !G.overlay;
    const items = [['calendar', 'Garden Calendar', 'C'], ['herbarium', 'Living Herbarium', 'J'], ['diary', 'Garden Diary', 'Y'], ['market', 'Market', 'M'], ['orders', 'Orders', 'O'], ['upgrades', 'Upgrades', 'U'], ['overlay', 'Water overlay', 'G']];
    els.menu.innerHTML = items.map(([id, label, key]) => `<button data-menu="${id}" class="${id === 'overlay' && G.overlay ? 'on' : ''}" title="${label} (${key})">${icon(id === 'overlay' ? 'flow' : id, 24)}<span>${label.split(' ').pop()}</span><kbd>${key}</kbd></button>`).join('')
      + `<button data-menu="endday" class="endday" title="Rest and start the next day (N)">${icon('moon', 24)}<span>Next day</span><kbd>N</kbd></button>`;
  }

  function renderDock(s) {
    els.tools.innerHTML = TOOLS.map((t) => `<button data-tool="${t.id}" class="${G.tool === t.id ? 'on' : ''}" title="${esc(t.label)}: ${esc(t.hint)}">${icon(t.id, 26)}<span>${t.label}</span><kbd>${t.key}</kbd></button>`).join('');
    const have = SPECIES_IDS.filter((id) => (s.seeds[id] ?? 0) > 0);
    if (!have.includes(G.seed)) G.seed = have[0] ?? null; // a seed is always in hand while any remain
    els.seeds.innerHTML = `<h3>Seeds <kbd>Tab</kbd> <em>${G.seed ? esc(SPECIES[G.seed].name) : ''}</em></h3><div class="chips">${have.length ? have.map((id) => `<button data-seed="${id}" class="chip ${G.seed === id ? 'on' : ''}" title="${esc(SPECIES[id].name)}: ${esc(SPECIES[id].season)}"><img alt="" src="${seedPacket(id)}"><b>${s.seeds[id]}</b></button>`).join('') : '<em>No seeds: visit the market (M)</em>'}</div>`;
    const crops = Object.keys(s.harvest).filter((id) => harvestCount(s, id) > 0);
    els.basket.innerHTML = `<h3>Basket</h3><div class="chips">${crops.length ? crops.map((id) => `<button data-crop="${id}" class="chip" title="${esc(SPECIES[id].name)}: quality ${pct(harvestQuality(s, id))}%"><img alt="" src="${produce(id)}"><b>${harvestCount(s, id)}</b></button>`).join('') : '<em>Nothing harvested yet</em>'}</div>`;
  }

  function render() {
    const s = G.state;
    renderAlmanac(s); renderPurse(s); renderObjective(s); renderMenu(); renderDock(s); tip();
  }

  // ---- hover card
  function planName(i) { const pl = G.state.plants[i]; return pl ? SPECIES[pl.sp].name : null; }

  // tomorrow's soil, cached per (day, energy, can, plant count, gate override): the hover tip asks every pointer move
  let soilKey = '', soilVal = null;
  function soilTomorrow(gates) {
    const s = G.state, key = [s.day, s.energy, s.can.water, Object.keys(s.plants).length, JSON.stringify(s.gates), JSON.stringify(gates)].join('|');
    if (key !== soilKey) { soilKey = key; soilVal = tomorrowSoil(s, gates); }
    return soilVal;
  }
  const pc = (v) => Math.round((v ?? 0) * 100) + '%';

  // Legend for the soil cutaway: shown only in the water overlay
  const legend = document.createElement('div'); legend.id = 'legend'; legend.hidden = true;
  legend.innerHTML = '<b>Irrigation view</b><span>arrows: water flowing downstream, thicker = more</span><span>beds: <i style="background:#f08a30"></i>too dry <i style="background:#4fd070"></i>in its ideal range <i style="background:#2a6ae0"></i>waterlogged</span><span>green arrow: bed being watered tonight</span>';
  document.body.appendChild(legend);

  // whether a bed's soil lands inside the crop's ideal band: the reason to open, close or ease a gate
  const verdict = (id, m) => { if (!id || m == null) return ''; const sp = SPECIES[id]; return m < sp.moist[1] ? '<b class="v dry">dry</b>' : m > sp.moist[2] ? '<b class="v wet">wet</b>' : '<b class="v ok">ideal</b>'; };

  // The plant the card describes: the hovered one, else the one the gardener last worked on, else the nearest within three tiles.
  function focusTile() {
    const s = G.state, h = G.hover;
    if (h && h.check && !h.check.gate && s.plants[h.tile]) return h.tile;
    if (G.focus != null && s.plants[G.focus]) return G.focus;
    let best = null, bd = 9;
    for (const k of Object.keys(s.plants)) { const [x, y] = xyOf(+k), d = (x + 0.5 - G.gp.x) ** 2 + (y + 0.5 - G.gp.z) ** 2; if (d < bd) { bd = d; best = +k; } }
    return best;
  }

  function tip() {
    const h = G.hover, s = G.state;
    const hovering = h && h.check;
    let html = '';
    if (hovering && h.check.gate) {
      const id = h.check.gate, cur = s.gates[id], next = cur === 1 ? 0.5 : cur === 0.5 ? 0 : 1, nm = (v) => (v === 1 ? 'open' : v === 0.5 ? 'half open' : 'closed');
      const pv = G.hoverGate;
      const rows = (pv?.rows ?? []).filter((r) => Math.abs(r.after - r.before) > 0.01).slice(0, 4);
      const asIs = rows.length ? soilTomorrow(null) : null, changed = rows.length ? soilTomorrow({ [id]: next }) : null; // tomorrow's soil with the gate as it is and as it would be
      const now = plan(s), then = plan(s, { [id]: next }), saved = now.drawn - then.drawn;
      html = `<h4>${icon('flow', 20)} Gate ${id}: ${nm(cur)} → ${nm(next)}</h4><p class="trade ${saved > 0.4 ? 'save' : saved < -0.4 ? 'spend' : ''}">Reservoir draw tonight: ${now.drawn.toFixed(1)} → ${then.drawn.toFixed(1)} units${saved > 0.4 ? ` (saves ${saved.toFixed(1)})` : saved < -0.4 ? ` (uses ${(-saved).toFixed(1)} more)` : ''}. Reservoir holds ${Math.round(s.reservoir.level)}.</p>${rows.length ? `<ul class="rows">${rows.map((r) => `<li><span>${r.plant ? esc(SPECIES[r.plant].name) : 'Bed ' + xyOf(r.tile).join(',')}</span><b class="${r.after > r.before ? 'up' : 'down'}">${r.before.toFixed(1)} → ${r.after.toFixed(1)} water</b><em>soil tomorrow: ${pc(asIs[r.tile]?.m)} ${verdict(r.plant, asIs[r.tile]?.m)} → ${pc(changed[r.tile]?.m)} ${verdict(r.plant, changed[r.tile]?.m)}</em></li>`).join('')}</ul><p class="small">Water units per night, and each bed's surface moisture tomorrow against its crop's ideal range (forecast of tonight's rules).</p>` : '<p class="small">No beds downstream change today.</p>'}`;
    } else {
      const i = hovering && (s.plants[h.tile] || s.tiles[h.tile]) ? h.tile : focusTile();
      const pl = s.plants[i], t = s.tiles[i], tool = TOOLS.find((x) => x.id === G.tool);
      if (i == null) { els.tip.hidden = true; return; }
      if (pl) {
        html = cropCard({ s, i, micro: G.micro, weather: G.weather, tomorrow: soilTomorrow(null), delivered: plan(s).delivered.get(i) ?? 0, overlay: false });
      } else if (t) {
        html = `<h4>${t.prep ? 'Prepared bed' : 'Wild ground'}</h4><div class="fits"><div><span>surface</span>${meter(t.m, 'water')}</div><div><span>deep</span>${meter(t.d ?? 0, 'water')}</div><div><span>nutrients</span>${meter(t.n, 'good')}</div><div><span>weeds</span>${meter(t.weeds, 'bad')}</div></div>`;
      } else html = `<h4>${KIND[i] === 'o' ? 'Orchard bed' : 'Path'}</h4>`;
      if (hovering && h.tile === i) {
        const c = h.check;
        html += `<p class="act ${c.ok ? 'ok' : 'no'}">${tool ? esc(tool.label) : ''}: ${c.look ? 'click to open its page' : c.ok ? (c.refill ? 'the gardener will refill the can first' : 'ready') : esc(c.reason ?? 'not now')}</p>`;
      }
    }
    els.tip.innerHTML = html; els.tip.hidden = !html;
    // irrigation view: a large soil section of the focused bed (surface and deep water, ideal band, roots, tonight's inflow, tomorrow)
    const f = G.overlay ? focusTile() : null;
    if (f != null && s.plants[f]) {
      const pl = s.plants[f], sp = SPECIES[pl.sp], tm = soilTomorrow(null)[f];
      els.section.innerHTML = `<h4><img alt="" src="${produce(pl.sp)}">${esc(sp.name)}: soil section</h4>${soilSection(s.tiles[f], pl, tm, plan(s).delivered.get(f) ?? 0)}<p class="small">Blue = water held now, yellow ticks = tomorrow. Dashed green lines bound the moisture ${esc(sp.name.toLowerCase())} likes. The root line shows how deep it reaches.</p>`;
      els.section.hidden = false;
    } else els.section.hidden = true;
  }

  // ---- feedback
  function toast(text, kind = 'info') {
    const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = text; els.toasts.appendChild(d);
    while (els.toasts.children.length > 4) els.toasts.firstChild.remove();
    setTimeout(() => d.classList.add('out'), 2600); setTimeout(() => d.remove(), 3100);
  }

  function banner(title, sub, ms = 2600) {
    els.banner.innerHTML = `<h2>${esc(title)}</h2><p>${esc(sub)}</p>`; els.banner.hidden = false; els.banner.classList.remove('show'); void els.banner.offsetWidth; els.banner.classList.add('show');
    clearTimeout(banner.t); banner.t = setTimeout(() => { els.banner.hidden = true; }, ms);
  }

  // A real item travels from the plant into the basket.
  const v = new THREE.Vector3();
  function fly(at, spId) {
    v.copy(at).project(G.stage.camera);
    const r = G.stage.renderer.domElement.getBoundingClientRect();
    const x = r.left + (v.x * 0.5 + 0.5) * r.width, y = r.top + (-v.y * 0.5 + 0.5) * r.height;
    const b = els.basket.getBoundingClientRect();
    const d = document.createElement('img'); d.className = 'fly'; d.src = produce(spId); d.alt = '';
    d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d);
    const dx = b.left + 50 - x, dy = b.top + 30 - y;
    d.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - 70}px)) scale(1.15)`, opacity: 1, offset: 0.45 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.45)`, opacity: 0.9 }], { duration: 750, easing: 'ease-in-out' }).onfinish = () => { d.remove(); els.basket.classList.add('pulse'); setTimeout(() => els.basket.classList.remove('pulse'), 300); G.changed(); };
  }

  // A short bold label that rises from a spot in the garden ("+25% water"): the real result of an action, drawn where it happened.
  function floatText(at, text, kind = '') {
    v.copy(at).project(G.stage.camera);
    const r = G.stage.renderer.domElement.getBoundingClientRect();
    const d = document.createElement('div'); d.className = 'floaty ' + kind; d.textContent = text;
    d.style.left = r.left + (v.x * 0.5 + 0.5) * r.width + 'px'; d.style.top = r.top + (-v.y * 0.5 + 0.5) * r.height + 'px';
    document.body.appendChild(d); setTimeout(() => d.remove(), 3200);
  }

  return { render, tip, toast, banner, fly, floatText, els };
}

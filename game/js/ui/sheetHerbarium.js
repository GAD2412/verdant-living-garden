// Living Herbarium: a working field guide. Plates are the game's own plant meshes rendered at real growth stages.
// For a species the player owns, it compares ideal conditions with the actual bed (or the best bed), names why growth is
// poor, and offers the actions that fix it, with their real costs.

import { SPECIES, SPECIES_IDS, stageOf } from '../sim/species.js';
import { CAUSE_TEXT, conditions } from '../sim/growth.js';
import { computeMicro } from '../sim/microclimate.js';
import { weatherOf } from '../sim/weather.js';
import { SHOP } from '../sim/actions.js';
import { harvestCount } from '../sim/garden.js';
import { xyOf } from '../sim/layout.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const bar = (v) => `<div class="meter"><i style="width:${Math.round(v * 100)}%;background:${v > 0.75 ? 'var(--forest-2)' : v > 0.45 ? 'var(--gold)' : 'var(--terra)'}"></i></div>`;
const range = (r, unit = '') => `${r[1]}–${r[2]}${unit}`;
const FIX = {
  water: { dry: ['Water it', 'water', 'Costs 1 can charge and 1 energy.'], wet: ['Close a gate or add mulch', 'gate', 'Waterlogged beds drain over a few days.'] },
  light: { dim: ['Move to a sunnier bed', 'move', 'Trees and buildings cast shade.'], hot: ['Choose a shaded or pond-side bed', 'move', 'Fit improves with shade.'] },
  heat: { cold: ['Use the greenhouse or a net', 'net', 'Greenhouse beds are frost-safe.'], hot: ['Mulch and water early', 'mulch', 'Mulch cuts evaporation.'] },
  soil: { poor: ['Apply compost', 'compost', `Costs 1 compost (${SHOP.compost?.cost ?? 6} coin each).`] },
};

function tileReading(G, i) {
  const s = G.state, pl = s.plants[i], sp = SPECIES[pl.sp];
  const c = conditions(s, computeMicro(s), weatherOf(s.seed, s.day), i);
  let worst = 'water', wv = c.fits.water;
  for (const k of ['light', 'heat', 'soil']) if (c.fits[k] < wv) { worst = k; wv = c.fits[k]; }
  const dir = worst === 'water' ? (c.moisture < sp.moist[1] ? 'dry' : 'wet') : worst === 'light' ? (c.light < sp.light[1] ? 'dim' : 'hot') : worst === 'heat' ? (c.temp < sp.temp[1] ? 'cold' : 'hot') : 'poor';
  return { c, worst, wv, dir, pl, tile: i };
}

export function herbarium(G, arg = {}) {
  const s = G.state, plated = (id) => G.portraits.portrait(id, 1, 0);
  const focusTile = arg.tile != null && s.plants[arg.tile] ? arg.tile : null;
  const id = focusTile != null ? s.plants[focusTile].sp : (arg.id && SPECIES[arg.id] ? arg.id : SPECIES_IDS.find((k) => s.discovered[k]) ?? SPECIES_IDS[0]);
  const sp = SPECIES[id], known = !!s.discovered[id] || (s.seeds[id] ?? 0) > 0;
  const list = SPECIES_IDS.map((k) => {
    const kn = !!s.discovered[k] || (s.seeds[k] ?? 0) > 0;
    return `<button data-act="herb|${k}" class="${k === id ? 'on' : ''}"><img class="${kn ? '' : 'lock'}" src="${plated(k)}" alt=""><span>${kn ? esc(SPECIES[k].name) : '???'}</span><small class="muted">${kn ? (s.seeds[k] ?? 0) : ''}</small></button>`;
  }).join('');
  if (!known) return { title: 'Living Herbarium', sub: 'Undiscovered', body: `<div class="herb"><div class="herb-list">${list}</div><p class="muted">Buy or earn seeds of this plant to record it in the herbarium.</p></div>` };
  const stages = [0.05, 0.2, 0.45, sp.bloom ? sp.bloom[0] - 0.05 : 0.7, sp.bloom ? (sp.bloom[0] + sp.bloom[1]) / 2 : 0.9, 1].map((p) => `<figure style="margin:0"><img src="${G.portraits.portrait(id, Math.min(1, Math.max(0.05, p)), 0)}" alt=""><figcaption class="small muted" style="text-align:center">${stageOf(sp, p).name}</figcaption></figure>`).join('');
  const beds = Object.keys(s.plants).filter((i) => s.plants[i].sp === id).map(Number);
  const rd = focusTile != null ? tileReading(G, focusTile) : beds.length ? beds.map((i) => tileReading(G, i)).sort((a, b) => a.wv - b.wv)[0] : null;
  const ideal = `<dl class="kv"><dt>Season</dt><dd>${esc(sp.season)}</dd><dt>Soil moisture</dt><dd>${Math.round(sp.moist[1] * 100)}–${Math.round(sp.moist[2] * 100)}%</dd><dt>Light</dt><dd>${Math.round(sp.light[1] * 100)}–${Math.round(sp.light[2] * 100)}%</dd><dt>Temperature</dt><dd>${range(sp.temp, '°C')}</dd><dt>Pollination</dt><dd>${sp.poll ? 'needs bees nearby for fruit' : 'not needed'}</dd><dt>Harvest</dt><dd>${sp.yield} per bed${sp.regrow ? ', regrows every ' + sp.regrow + ' days' : ''}; sells ${sp.price} coin</dd></dl>`;
  let now = '<p class="muted small">Not planted yet. Sow it in a prepared bed to see live conditions here.</p>';
  if (rd) {
    const { c, worst, dir, pl } = rd, st = stageOf(sp, pl.p), [x, y] = xyOf(rd.tile);
    const rows = [['Water', c.fits.water], ['Light', c.fits.light], ['Heat', c.fits.heat], ['Soil', c.fits.soil]].map(([n, v]) => `<div class="fit"><span>${n}</span>${bar(v)}<b>${Math.round(v * 100)}</b></div>`).join('');
    const fix = rd.wv < 0.8 ? FIX[worst][dir] : null;
    now = `<h3 style="margin:8px 0 2px">${focusTile != null ? 'This bed' : 'Weakest bed'} (${x},${y}) · ${st.name}, ${Math.round(pl.p * 100)}%</h3>${rows}
      <p>${rd.wv < 0.8 ? `Growth is held back: <b>${CAUSE_TEXT[worst](c, sp)}</b>.` : 'Conditions are good here.'}${pl.pests > 0.3 ? ' <span class="tag bad">pests</span>' : ''}</p>
      ${fix ? `<p class="card small"><b>${fix[0]}.</b> ${fix[2]}</p>` : ''}`;
  }
  const buy = { cost: sp.seed * 3 }, canBuy = !sp.rare; // buySeeds sells a packet of 3
  return {
    title: 'Living Herbarium', sub: `${beds.length} planted · ${harvestCount(s, id)} in basket`,
    body: `<div class="herb"><div class="herb-list">${list}</div><div><div class="plate"><img class="big" src="${G.portraits.portrait(id, 1, 0, 1.0)}" alt="${esc(sp.name)}"><div><h2 class="big-title" style="font-size:28px">${esc(sp.name)}</h2><i class="muted">${esc(sp.latin)}</i><p>${esc(sp.tip)}</p><div class="stages">${stages}</div></div></div>
      <div class="grid g2" style="margin-top:10px"><div class="card"><h3>Ideal conditions</h3>${ideal}</div><div class="card"><h3>Current conditions</h3>${now}</div></div>
      <p style="margin-top:8px">${canBuy ? `<button class="btn" data-act="buyseed|${id}" ${s.money < buy.cost ? 'disabled' : ''}>Buy 3 seeds · ${buy.cost} coin</button>` : '<span class="tag warn">Rare: earned from orders only</span>'} <button class="btn alt" data-act="pick|${id}">Use these seeds</button></p></div></div>`,
  };
}

export const herbariumActions = {
  herb: (G, [id], { open }) => { open('herbarium', { id }); return false; },
  pick: (G, [id], { close }) => { G.seed = id; G.control.selectTool('plant'); close(); return false; },
};

// A scripted gardener that plays the real rules (no shortcuts): it proves the campaign is winnable and builds the
// screenshot scenes. It sows by season and by open orders, waters by need, weeds, de-pests, harvests and sells.

import { newGame, advanceDay, festivalScore, buyUpgrade } from '../sim/game.js';
import * as A from '../sim/actions.js';
import { deliver, openOrders, canDeliver, ORDER_BOOK } from '../sim/orders.js';
import { PLOT_TILES, KIND, PLOTS_BESIDE, nearPond } from '../sim/layout.js';
import { SPECIES, fit4 } from '../sim/species.js';
import { weatherOf, seasonOf } from '../sim/weather.js';
import { computeMicro } from '../sim/microclimate.js';
import { harvestCount } from '../sim/garden.js';

const BESIDE = new Set([...PLOTS_BESIDE.values()].flat());
const BEDS = PLOT_TILES.filter((i) => KIND[i] === 'p').sort((a, b) => BESIDE.has(b) - BESIDE.has(a) || a - b);
const OF_KIND = (k) => PLOT_TILES.filter((i) => KIND[i] === k);
const SEASON_PICKS = [
  ['radish', 'lettuce', 'carrot', 'pea', 'tulip', 'strawberry', 'cabbage'],
  ['tomato', 'sunflower', 'pumpkin', 'strawberry', 'lavender', 'rose', 'carrot'],
  ['cabbage', 'lavender', 'tulip', 'lettuce', 'radish', 'carrot', 'pea', 'fern'],
  ['radish', 'tulip', 'lettuce', 'cabbage', 'fern'],
];
const RESERVE = 10; // energy kept for tending

const growing = (s, sp) => Object.values(s.plants).filter((p) => p.sp === sp).length;
const expected = (s, sp) => harvestCount(s, sp) + growing(s, sp) * SPECIES[sp].yield * 0.65;

// What the open orders still need, soonest deadline first: [species, still missing].
function demand(s) {
  return openOrders(s)
    .filter((o) => SPECIES[o.item].grow / 0.8 <= o.due - s.day)
    .sort((a, b) => a.due - b.due)
    .map((o) => [o.item, o.qty + 1 - expected(s, o.item)])
    .filter(([, miss]) => miss > 0);
}

function pickSpecies(s, w, bedKind, picks, taken) {
  if (bedKind === 'o') return (s.seeds.apple > 0 || s.money > 40) && growing(s, 'apple') + (taken.apple ?? 0) < 2 ? 'apple' : null;
  // late autumn: only frost-hardy crops go outdoors; the glasshouse takes the rest
  const hardyOnly = s.day >= 25 && bedKind !== 'g' && bedKind !== 'k';
  const ok = (id) => !hardyOnly || SPECIES[id].temp[0] <= -4;
  const want = demand(s).map(([id]) => id).filter((id) => SPECIES[id].kind !== 'tree' && ok(id) && (bedKind !== 'g' || picks.includes(id)));
  const pool = [...want, ...picks.filter((id) => ok(id) && fit4(w.temp, SPECIES[id].temp) > 0.55).sort((a, b) => growing(s, a) - growing(s, b))];
  // a gardener spreads risk: no single crop fills more than a dozen beds (a lavender monoculture sulks in winter light)
  for (const id of pool) if (id !== 'fern' && fit4(w.temp, SPECIES[id].temp) > 0.4 && growing(s, id) + (taken[id] ?? 0) < 12) return id; // ferns are placed by hand below
  return null;
}

export function tend(s) {
  const micro = computeMicro(s), tomorrow = weatherOf(s.seed, s.day + 1);
  const dry = Object.keys(s.plants).map(Number).sort((a, b) => s.tiles[a].m - s.tiles[b].m);
  for (const i of dry) {
    const p = s.plants[i], t = s.tiles[i], sp = SPECIES[p.sp];
    if (p.pests > 0.3) A.removePests(s, i);
    if (p.p >= 1) { A.harvest(s, i); continue; }
    if (tomorrow.frost && p.p >= 0.8 && tomorrow.nightMin < sp.temp[0] + 1 && !micro[i].safe) { A.harvest(s, i); continue; }
    while (t.m < sp.moist[1] - 0.02 && s.energy > 2) { if (s.can.water < 1) A.refill(s); if (!A.water(s, i).ok) break; }
    if (t.n < 0.3 && s.supplies.compost > 0) A.compost(s, i);
    if (t.weeds > 0.35 && s.energy > RESERVE) A.weed(s, i);
  }
}

export function sow(s) {
  const w = weatherOf(s.seed, s.day), season = seasonOf(s.day), taken = {};
  const picks = SEASON_PICKS[season];
  const micro = computeMicro(s), sunny = (a, b) => micro[b].light - micro[a].light;
  const beds = season === 3 ? [...OF_KIND('g'), ...OF_KIND('k')] : [...OF_KIND('o').sort(sunny), ...BEDS.filter((b) => micro[b].light > 0.25), ...OF_KIND('g'), ...OF_KIND('k')];
  for (const i of beds) {
    if (s.energy <= RESERVE || s.plants[i]) continue;
    const kind = KIND[i], sp = pickSpecies(s, w, kind, kind === 'g' ? SEASON_PICKS[3] : picks, taken);
    if (!sp || (kind === 'k' && sp !== 'pea' && SPECIES[sp].kind === 'climber') ) continue;
    if ((s.seeds[sp] ?? 0) < 1 && s.money >= SPECIES[sp].seed * 3 + 10) A.buySeeds(s, sp);
    if ((s.seeds[sp] ?? 0) < 1) continue;
    A.prepare(s, i);
    if (A.plant(s, i, sp).ok) taken[sp] = (taken[sp] ?? 0) + 1;
  }
  if (demand(s).some(([id]) => id === 'fern') && s.energy > RESERVE) { // ferns want the dimmest bed
    const i = BEDS.filter((b) => !s.plants[b]).sort((a, b) => micro[a].light - micro[b].light)[0];
    if (i != null && ((s.seeds.fern ?? 0) > 0 || (s.money >= 22 && A.buySeeds(s, 'fern').ok))) { A.prepare(s, i); A.plant(s, i, 'fern'); }
  }
  for (const rare of ['moonpetal', 'emberGourd']) {
    if ((s.seeds[rare] ?? 0) < 1 || (rare === 'emberGourd' && seasonOf(s.day) < 1)) continue; // heat-lovers wait for summer
    const free = BEDS.filter((b) => !s.plants[b]);
    // the lily wants the pond's humidity; the gourd wants the sunniest, warmest bed
    const i = rare === 'moonpetal' ? free.sort((a, b) => nearPond(a) - nearPond(b))[0] : free.sort((a, b) => computeMicro(s)[b].light - computeMicro(s)[a].light)[0];
    if (i != null) { A.prepare(s, i); A.plant(s, i, rare); }
  }
}

export function trade(s) {
  for (const o of openOrders(s)) if (canDeliver(s, o)) deliver(s, o.id);
  const need = Object.fromEntries(openOrders(s).map((o) => [o.item, o.qty]));
  for (const id of Object.keys(s.harvest)) {
    const spare = harvestCount(s, id) - (need[id] ?? 0) - 3; // keeps a few of everything in the basket
    if (spare > 0 && SPECIES[id].price >= 4) A.sell(s, id, spare);
  }
  if (s.money > 70 && s.supplies.compost < 3) A.buySupply(s, 'compost');
  if (s.day >= 8 && s.money > 170 && !s.upgrades.helper) buyUpgrade(s, 'helper');
}

export function playDay(s) {
  trade(s); tend(s); sow(s); trade(s);
  const report = advanceDay(s);
  s.energy = Math.max(s.energy, 64);
  return report;
}

export function playCampaign(seed = 7, until = 48) {
  const s = newGame(seed);
  while (s.day <= until && s.status === 'playing') playDay(s);
  return s;
}

export { festivalScore, ORDER_BOOK };

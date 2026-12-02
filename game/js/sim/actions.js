// Every player action goes through here: validate, mutate the authoritative state, return {ok, reason, ...} for feedback.
// Conservation rule: seeds, harvest, supplies and money change only in these functions and in the daily tick.

import { SPECIES } from './species.js';
import { KIND, isPlotKind, GATES } from './layout.js';
import { CAN_CAP, CAP_UNITS, say, addHarvest, takeHarvest, harvestCount } from './garden.js';
import { fruitSet } from './ecology.js';
import { clamp } from './rng.js';

const fail = (reason) => ({ ok: false, reason });
const ENERGY = { prepare: 1, plant: 1, water: 1, compost: 1, weed: 1, harvest: 1, mulch: 1, net: 1, pest: 1, spray: 1 };

function spend(state, kind, tile) {
  if (state.energy < ENERGY[kind]) return false;
  state.energy -= ENERGY[kind];
  const c = ((state.care ??= {})[tile] ??= []); // today's care on this bed, for the garden diary
  if (!c.includes(kind)) c.push(kind);
  return true;
}

export function prepare(state, i) {
  const t = state.tiles[i];
  if (!t) return fail('not a bed');
  if (t.prep && t.weeds < 0.05) return fail('already prepared');
  if (!spend(state, 'prepare', i)) return fail('too tired');
  t.prep = true; t.weeds = 0; t.n = clamp(t.n + 0.1, 0, 1);
  return { ok: true };
}

export function plant(state, i, id) {
  const t = state.tiles[i];
  if (!t || !t.prep) return fail('dig the bed first');
  if (state.plants[i]) return fail('bed is taken');
  if ((state.seeds[id] ?? 0) < 1) return fail('no seed');
  const sp = SPECIES[id];
  if (sp.kind === 'tree' && KIND[i] !== 'o') return fail('trees need an orchard bed');
  if (sp.kind !== 'tree' && KIND[i] === 'o') return fail('orchard beds hold trees');
  if (sp.kind === 'climber' && KIND[i] !== 'k' && KIND[i] !== 'p') return fail('needs a trellis');
  if (!spend(state, 'plant', i)) return fail('too tired');
  state.seeds[id] -= 1;
  state.plants[i] = { sp: id, p: 0.01, age: 0, health: 1, pests: 0, rot: 0, damage: 0, harvests: 0, pol: 0, polDays: 0, planted: state.day };
  state.stats.planted += 1;
  state.discovered[id] = true;
  return { ok: true };
}

export function water(state, i) {
  const t = state.tiles[i];
  if (!t || !t.prep) return fail('nothing to water');
  if (state.can.water < 1) return fail('can empty');
  if (!spend(state, 'water', i)) return fail('too tired');
  const amount = 1;
  state.can.water -= amount;
  t.m = clamp(t.m + amount / CAP_UNITS * 1.1, 0, 1.2);
  return { ok: true, amount };
}

export function refill(state) {
  if (state.can.water >= state.can.cap) return fail('can is full');
  const take = Math.min(state.can.cap - state.can.water, state.reservoir.level + 1000);
  state.can.water += take;
  return { ok: true, amount: take };
}

export function compost(state, i) {
  const t = state.tiles[i];
  if (!t || !t.prep) return fail('dig the bed first');
  if (state.supplies.compost < 1) return fail('no compost');
  if (!spend(state, 'compost', i)) return fail('too tired');
  state.supplies.compost -= 1;
  t.n = clamp(t.n + 0.4, 0, 1);
  return { ok: true };
}

export function weed(state, i) {
  const t = state.tiles[i];
  if (!t || t.weeds < 0.05) return fail('no weeds');
  if (!spend(state, 'weed', i)) return fail('too tired');
  t.weeds = 0;
  return { ok: true };
}

export function mulch(state, i) {
  const t = state.tiles[i];
  if (!t || !t.prep) return fail('dig the bed first');
  if (t.mulch > 0) return fail('already mulched');
  if (state.supplies.mulch < 1) return fail('no mulch');
  if (!spend(state, 'mulch', i)) return fail('too tired');
  state.supplies.mulch -= 1;
  t.mulch = 1;
  return { ok: true };
}

export function netBed(state, i) {
  const t = state.tiles[i];
  if (!t || !t.prep) return fail('dig the bed first');
  if (t.net) return fail('already netted');
  if (state.supplies.net < 1) return fail('no netting');
  if (!spend(state, 'net', i)) return fail('too tired');
  state.supplies.net -= 1;
  t.net = true;
  return { ok: true };
}

export function removePests(state, i) {
  const pl = state.plants[i];
  if (!pl || pl.pests < 0.05) return fail('no pests here');
  if (!spend(state, 'pest', i)) return fail('too tired');
  pl.pests = Math.max(0, pl.pests - 0.7);
  return { ok: true };
}

export function spray(state, i) {
  const t = state.tiles[i], pl = state.plants[i];
  if (!pl) return fail('nothing to spray');
  if (state.supplies.soap < 1) return fail('no soap spray');
  if (!spend(state, 'spray', i)) return fail('too tired');
  state.supplies.soap -= 1;
  pl.pests = Math.max(0, pl.pests - 0.6);
  t.spray = 3; // pests are held back for three days, and the spray also costs bees a little
  state.wildlife.bees = Math.max(0, state.wildlife.bees - 1);
  return { ok: true };
}

export function harvest(state, i) {
  const pl = state.plants[i];
  if (!pl) return fail('nothing growing');
  const sp = SPECIES[pl.sp];
  const early = pl.p >= 0.8 && pl.p < 1 && sp.kind !== 'flower' && sp.kind !== 'tree';
  if (pl.p < 1 && !early) return fail('not ripe');
  if (!spend(state, 'harvest', i)) return fail('too tired');
  const set = fruitSet(state, i);
  const quality = clamp(0.4 + 0.5 * pl.health + 0.2 * (1 - pl.pests) - (early ? 0.25 : 0), 0.2, 1);
  let n = Math.max(1, Math.round(sp.yield * set * (early ? 0.6 : 1) * (0.6 + 0.4 * pl.health)));
  if (pl.sp === 'sunflower' || pl.sp === 'lavender') n = Math.max(1, n);
  addHarvest(state, pl.sp, n, quality);
  state.stats.harvested += n;
  state.stats.grown[pl.sp] = (state.stats.grown[pl.sp] ?? 0) + n;
  pl.harvests += 1;
  const out = { ok: true, n, quality, set, early, sp: pl.sp };
  if (sp.regrow != null && !early) { pl.p = sp.regrow; pl.pol = 0; pl.polDays = 0; pl.over = 0; out.regrows = true; }
  else delete state.plants[i];
  if (sp.seed && sp.seedReturn !== false && !out.regrows && (pl.sp !== 'apple')) { /* seeds are bought, not returned */ }
  return out;
}

export function removePlant(state, i) {
  if (!state.plants[i]) return fail('nothing here');
  delete state.plants[i];
  return { ok: true };
}

export function setGate(state, id, value) {
  if (!GATES.some((g) => g.id === id)) return fail('no such gate');
  state.gates[id] = value;
  return { ok: true };
}
export function cycleGate(state, id) {
  const cur = state.gates[id] ?? 1;
  return setGate(state, id, cur === 1 ? 0.5 : cur === 0.5 ? 0 : 1);
}

export const SHOP = {
  seeds: (id) => ({ cost: SPECIES[id].seed, grants: { seeds: { [id]: 3 } } }),
  compost: { cost: 6 },
  mulch: { cost: 5 },
  net: { cost: 9 },
  soap: { cost: 7 },
};

export function buySeeds(state, id) {
  const sp = SPECIES[id];
  if (!sp || sp.rare) return fail('not for sale');
  const cost = sp.seed * 3;
  if (state.money < cost) return fail('not enough coins');
  state.money -= cost;
  state.seeds[id] = (state.seeds[id] ?? 0) + 3;
  state.discovered[id] = true;
  return { ok: true, cost };
}
export function buySupply(state, kind) {
  const cost = SHOP[kind]?.cost;
  if (!cost) return fail('unknown supply');
  if (state.money < cost) return fail('not enough coins');
  state.money -= cost;
  state.supplies[kind] += 1;
  return { ok: true, cost };
}

// What one unit of this crop sells for at its current average quality: the market screen, the basket and sell() all use it.
export const sellPrice = (state, id) => Math.max(1, Math.round(SPECIES[id].price * (0.6 + 0.4 * (state.harvest[id].q / state.harvest[id].n))));

export function sell(state, id, n = 1) {
  const sp = SPECIES[id];
  const have = harvestCount(state, id);
  n = Math.min(n, have);
  if (n < 1) return fail('nothing to sell');
  const each = sellPrice(state, id);
  takeHarvest(state, id, n);
  state.money += each * n;
  state.stats.sold += n;
  state.stats.earned += each * n;
  return { ok: true, n, each, total: each * n };
}

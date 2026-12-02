// Authoritative garden state: a plain JSON-cloneable object (so the forecast can clone and fast-forward it).
// Presentation never writes to it; only actions.js and the daily tick in game.js do.

import { SPECIES } from './species.js';
import { W, H, KIND, PLOT_TILES, isPlotKind, idx } from './layout.js';
import { hash01 } from './rng.js';

export const CAN_CAP = 12;
export const ENERGY_MAX = 64;
export const CAP_UNITS = 4; // can/channel water units that raise one tile's moisture from 0 to 1

export function newGarden(seed = 7) {
  const tiles = new Array(W * H);
  for (let i = 0; i < W * H; i++) {
    tiles[i] = isPlotKind(KIND[i]) || KIND[i] === 'o'
      ? { m: 0.18 + hash01(seed, i, 1) * 0.1, d: 0.2 + hash01(seed, i, 4) * 0.1, n: 0.25 + hash01(seed, i, 2) * 0.2, prep: false, weeds: 0.6 + hash01(seed, i, 3) * 0.4, mulch: 0, net: false, spray: 0 }
      : null;
  }
  // The inherited garden: a few beds beside the cottage are already dug so the first day has something to do.
  for (const [x, y] of [[8, 3], [9, 3], [10, 3], [11, 3], [12, 3], [13, 3], [13, 4], [12, 4]]) {
    const t = tiles[idx(x, y)];
    t.prep = true; t.weeds = 0; t.n = 0.5; t.m = 0.4; t.d = 0.3;
  }
  return {
    seed, day: 1, money: 140, rep: 0, energy: ENERGY_MAX,
    can: { water: CAN_CAP, cap: CAN_CAP },
    reservoir: { level: 70, cap: 120 },
    gates: { A: 1, b: 1, c: 1, d: 1, e: 1, f: 1 },
    tiles,
    plants: {},
    seeds: { carrot: 4, radish: 6, lettuce: 4, pea: 4, sunflower: 2, tulip: 3 },
    harvest: {},
    supplies: { compost: 4, mulch: 2, net: 0, soap: 0 },
    upgrades: {},
    orders: [],
    wildlife: { bees: 0, ladybugs: [], visits: [] },
    discovered: { carrot: true, radish: true, lettuce: true, pea: true, sunflower: true, tulip: true },
    stats: { harvested: 0, planted: 0, sold: 0, earned: 0, deliveries: 0, died: 0, bloomed: {}, grown: {} },
    log: [],
    status: 'playing',
    festival: null,
  };
}

export function say(state, kind, text, extra = {}) {
  state.log.push({ day: state.day, kind, text, ...extra });
  if (state.log.length > 80) state.log.shift();
}

export const plantAt = (state, i) => state.plants[i] ?? null;
export const speciesAt = (state, i) => (state.plants[i] ? SPECIES[state.plants[i].sp] : null);
export const harvestCount = (state, id) => state.harvest[id]?.n ?? 0;
export const harvestQuality = (state, id) => (state.harvest[id]?.n ? state.harvest[id].q / state.harvest[id].n : 0);

export function addHarvest(state, id, n, quality) {
  const h = state.harvest[id] ?? (state.harvest[id] = { n: 0, q: 0 });
  h.n += n; h.q += quality * n;
}
export function takeHarvest(state, id, n) {
  const h = state.harvest[id];
  if (!h || h.n < n) return false;
  const avg = h.q / h.n;
  h.n -= n; h.q = h.n ? avg * h.n : 0;
  return true;
}

export const livePlants = (state) => Object.values(state.plants);

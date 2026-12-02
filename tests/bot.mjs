// A simple scripted gardener that plays the real rules (no shortcuts): used by the campaign tests and the screenshot scenes.
import * as A from '../game/js/sim/actions.js';
import { advanceDay, newGame, buyUpgrade, festivalScore, continueGarden } from '../game/js/sim/game.js';
import { deliver, openOrders, canDeliver } from '../game/js/sim/orders.js';
import { PLOT_TILES, KIND, PLOTS_BESIDE } from '../game/js/sim/layout.js';
import { SPECIES } from '../game/js/sim/species.js';
import { seasonOf, weatherOf } from '../game/js/sim/weather.js';

const BESIDE = new Set([...PLOTS_BESIDE.values()].flat()); // beds a channel waters by itself
const BEDS = PLOT_TILES.filter((i) => KIND[i] === 'p').sort((a, b) => BESIDE.has(b) - BESIDE.has(a));
const PLAN = [ // [first day, last day, species, beds]: sown when the order arrives (trees earlier), sized to the quantity wanted
  [1, 4, 'radish', 3], [3, 6, 'lettuce', 3], [4, 7, 'tulip', 3], [8, 10, 'pea', 3], [11, 13, 'strawberry', 3], [14, 16, 'tomato', 3],
  [18, 20, 'lavender', 3], [22, 24, 'sunflower', 3], [24, 26, 'pumpkin', 3], [30, 32, 'cabbage', 3], [32, 34, 'rose', 4], [34, 36, 'fern', 4],
];

export function tend(s) {
  const rainy = weatherOf(s.seed, s.day).rain > 0.3;
  for (const i of Object.keys(s.plants).map(Number)) {
    const t = s.tiles[i];
    for (let k = 0; k < 4 && t.m < (rainy ? 0.3 : 0.5); k++) { if (s.can.water < 1) A.refill(s); A.water(s, i); }
    if (t.weeds > 0.3) A.weed(s, i);
    if (s.plants[i].pests > 0.3) A.removePests(s, i);
    if (s.plants[i].p >= 1) A.harvest(s, i); // wait for ripe: early picks are small and poor
  }
}

export function sowToday(s) {
  for (const [from, to, sp, n] of PLAN) {
    if (s.day < from || s.day > to) continue;
    const mine = Object.values(s.plants).filter((p) => p.sp === sp).length;
    for (const i of BEDS) {
      if (mine >= n || s.plants[i]) continue;
      if ((s.seeds[sp] ?? 0) < 1) A.buySeeds(s, sp);
      A.prepare(s, i); if (A.plant(s, i, sp).ok) break;
    }
  }
}

export function playDay(s) {
  tend(s); sowToday(s);
  for (const o of openOrders(s)) if (canDeliver(s, o)) deliver(s, o.id);
  const r = advanceDay(s); s.energy = Math.max(s.energy, 36);
  return r;
}

export function playCampaign(seed = 7, until = 48) {
  const s = newGame(seed);
  while (s.day <= until && s.status === 'playing') playDay(s);
  return s;
}
export { festivalScore, continueGarden, buyUpgrade, SPECIES, seasonOf };

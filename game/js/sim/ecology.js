// Pollinators, ladybugs and aphids. Everything is derived from the plants actually growing:
// blooms attract bees, bees raise fruit set on pollination-dependent crops nearby, flowers house ladybugs,
// ladybugs eat aphids, and aphids spread to susceptible neighbours when the weather suits them.

import { SPECIES, isBlooming } from './species.js';
import { xyOf, neighbors4, W, H, idx } from './layout.js';
import { hash01, clamp } from './rng.js';

const dist = (a, b) => { const [ax, ay] = xyOf(a), [bx, by] = xyOf(b); return Math.hypot(ax - bx, ay - by); };
const POLL_RANGE = 6;
const LADY_RANGE = 3.2;

export function bloomPower(state, i) {
  const pl = state.plants[i];
  if (!pl) return 0;
  const sp = SPECIES[pl.sp];
  return isBlooming(sp, pl.p) ? sp.attracts * clamp(pl.health ?? 1, 0.3, 1) : 0;
}

export function pollinatorCount(state, weather) {
  let power = 0;
  for (const k of Object.keys(state.plants)) power += bloomPower(state, Number(k));
  const weatherOk = weather.rain < 0.5 && weather.temp > 8 ? 1 : 0.2;
  return Math.round(clamp(power * 0.9, 0, 12) * weatherOk * (state.upgrades.hive ? 1.4 : 1));
}

// How well pollinated is the plant at tile i? 0..1, with a human-readable reason for the herbarium.
export function pollinationAt(state, i, bees) {
  const pl = state.plants[i];
  const sp = SPECIES[pl.sp];
  if (!sp.poll) return { score: 1, why: 'self-fertile' };
  let nearby = 0;
  for (const k of Object.keys(state.plants)) {
    const j = Number(k);
    if (j === i) continue;
    const bp = bloomPower(state, j);
    if (bp > 0 && dist(i, j) <= POLL_RANGE) nearby += bp * (1 - dist(i, j) / (POLL_RANGE + 1));
  }
  const score = clamp(nearby * 0.5 * (bees > 0 ? 1 : 0.2) + (state.upgrades.hive ? 0.2 : 0), 0, 1);
  return { score, why: score > 0.7 ? 'many blooms nearby' : score > 0.3 ? 'a few blooms nearby' : 'few flowers nearby' };
}

export const ladybugHabitat = (state, i) => {
  let h = 0;
  for (const k of Object.keys(state.plants)) {
    const j = Number(k), sp = SPECIES[state.plants[j].sp];
    if (sp.habitat && dist(i, j) <= LADY_RANGE) h += state.plants[j].p > 0.4 ? 1 : 0.4;
  }
  return h;
};

export function dailyEcology(state, weather) {
  const events = [];
  const seed = state.seed, day = state.day;
  const bees = pollinatorCount(state, weather);
  state.wildlife.bees = bees;
  // Ladybugs settle beside habitat plants (lavender, roses, moonpetal) and move toward aphids.
  const lady = new Set();
  for (const k of Object.keys(state.plants)) {
    const i = Number(k);
    if (ladybugHabitat(state, i) > 0.9) lady.add(i);
  }
  state.wildlife.ladybugs = [...lady];
  const warm = weather.temp > 12 && weather.temp < 32 ? 1 : 0.2;
  for (const k of Object.keys(state.plants)) {
    const i = Number(k);
    const pl = state.plants[i], sp = SPECIES[pl.sp];
    if (pl.p >= 1 && pl.sp !== 'apple') { /* aphids still bother ripe plants */ }
    const t = state.tiles[i];
    // Aphids arrive on susceptible plants, spread from neighbours, and are blocked by nets or soap.
    let arrive = sp.pest * 0.05 * warm;
    for (const n of neighbors4(i)) { const o = state.plants[n]; if (o && o.pests > 0.3) arrive += sp.pest * 0.35 * o.pests * warm; }
    if (pl.pests > 0) arrive += pl.pests * 0.3;
    let guard = 0;
    for (const L of lady) if (dist(i, L) <= LADY_RANGE) guard += 0.45;
    if (t.net) arrive *= 0.1;
    if (t.spray > 0) { arrive *= 0.2; t.spray -= 1; }
    const roll = hash01(seed, day, i, 77);
    const before = pl.pests;
    if (roll < arrive) pl.pests = clamp(pl.pests + 0.34, 0, 1);
    pl.pests = clamp(pl.pests - guard * 0.3 - (t.net ? 0.15 : 0), 0, 1);
    if (before < 0.3 && pl.pests >= 0.3) events.push({ kind: 'pest', tile: i, sp: pl.sp });
    if (before > 0.3 && pl.pests < 0.1) events.push({ kind: 'cleared', tile: i, sp: pl.sp, byLadybug: guard > 0 });
  }
  return { bees, events };
}

// Fruit set: on the day a pollination-dependent plant ripens, fruit count depends on how well it was pollinated while flowering.
export function accruePollination(state, weather, bees) {
  for (const k of Object.keys(state.plants)) {
    const i = Number(k), pl = state.plants[i], sp = SPECIES[pl.sp];
    if (!sp.poll || !isBlooming(sp, pl.p)) continue;
    const { score } = pollinationAt(state, i, bees);
    pl.pol = (pl.pol ?? 0) + score;
    pl.polDays = (pl.polDays ?? 0) + 1;
  }
}

export function fruitSet(state, i) {
  const pl = state.plants[i], sp = SPECIES[pl.sp];
  if (!sp.poll) return 1;
  const avg = pl.polDays ? pl.pol / pl.polDays : 0;
  return clamp(1 - sp.poll + sp.poll * avg, 0.1, 1);
}

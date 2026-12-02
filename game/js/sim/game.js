// The daily tick and the campaign. advanceDay is the only place time moves; everything it does is deterministic in
// (state, seed), so forecast() can clone the state and run it ahead to predict real outcomes.

import { SPECIES, stageOf } from './species.js';
import { weatherOf, seasonOf, SEASON_DAYS, YEAR_DAYS, reservoirRecharge, SEASONS } from './weather.js';
import { computeMicro } from './microclimate.js';
import { applyIrrigation } from './irrigation.js';
import { recordDay } from './diary.js';
import { growPlant, rainfall, soakNight, rootDraw } from './growth.js';
import { dailyEcology, accruePollination } from './ecology.js';
import { offerOrders, expireOrders, openOrders } from './orders.js';
import { ENERGY_MAX, say, newGarden } from './garden.js';
import { clamp, hash01 } from './rng.js';
import { PLOT_TILES } from './layout.js';

export const FESTIVAL_DAY = YEAR_DAYS; // the Grand Bloom Festival closes the fourth season
// The day the world is drawn at: the festival is held on the last winter day, so the garden stays in its final season.
export const shownDay = (s) => (s.status === 'won' ? FESTIVAL_DAY : s.day);

export const UPGRADES = {
  pump: { name: 'Sluice pump', cost: 80, text: 'The reservoir pushes 50% more water through the trunk each day.' },
  hive: { name: 'Bee hive', cost: 60, text: 'More pollinators: fruit set rises on every pollination-dependent crop.' },
  heater: { name: 'Greenhouse stove', cost: 100, text: 'The greenhouse stays 3 degrees warmer, so winter crops survive.' },
  helper: { name: 'Garden helper', cost: 90, text: 'A second gardener walks the terraces: harvests ripe crops and waters thirsty beds, drawing on the same can and reservoir.' },
  can: { name: 'Large can', cost: 40, text: 'Carry 20 water instead of 12.' },
};

export function buyUpgrade(state, id) {
  const u = UPGRADES[id];
  if (!u || state.upgrades[id]) return { ok: false, reason: 'unavailable' };
  if (state.money < u.cost) return { ok: false, reason: 'not enough coins' };
  state.money -= u.cost; state.upgrades[id] = true;
  if (id === 'can') { state.can.cap = 20; state.can.water = 20; }
  return { ok: true };
}

// Runs one night. Returns a report the UI uses for the daily results panel.
// A fresh campaign: the first order is already on the board at dawn of day 1.
export function newGame(seed) {
  const state = newGarden(seed);
  offerOrders(state);
  return state;
}

export function advanceDay(state) {
  const today = state.day;
  const wToday = weatherOf(state.seed, today);
  const report = { day: today, weather: wToday, grown: [], died: [], harvestable: [], ripened: [], pests: [], events: [], water: 0, startMoney: state.money, hurt: [], recovered: [], soil: { dry: { before: 0, after: 0 }, ideal: { before: 0, after: 0 }, wet: { before: 0, after: 0 }, surfaceBefore: 0, surfaceAfter: 0, deepBefore: 0, deepAfter: 0, n: 0 } };
  const micro = computeMicro(state);
  const before = Object.fromEntries(Object.entries(state.plants).map(([k, p]) => [k, SPECIES[p.sp].bloom && p.p]));
  // what the day brought in, and the state of every planted bed at the evening bell: the night report compares it with the morning
  const ds = state.dayStart ?? { money: state.money, deliveries: 0, harvested: 0 };
  report.income = state.money - ds.money; report.orders = state.stats.deliveries - ds.deliveries; report.picked = state.stats.harvested - ds.harvested;
  const eve = Object.fromEntries(Object.entries(state.plants).map(([k, p]) => [k, { p: p.p, health: p.health, stage: stageOf(SPECIES[p.sp], p.p).name, m: state.tiles[k].m, d: state.tiles[k].d }]));
  const irr = applyIrrigation(state);
  report.water = irr.drawn;
  rainfall(state, wToday, micro);
  soakNight(state, micro);
  const eco = dailyEcology(state, wToday);
  accruePollination(state, wToday, eco.bees);
  report.bees = eco.bees;
  for (const e of eco.events) report.pests.push(e);
  for (const k of Object.keys(state.plants)) {
    const i = Number(k);
    const pl = state.plants[i];
    const wasRipe = pl.p >= 1;
    rootDraw(state, i);
    const r = growPlant(state, micro, wToday, i);
    if (r.died) {
      report.died.push({ tile: i, sp: pl.sp, cause: pl.cause ?? (r.rotted ? 'overripe' : 'stress') });
      state.stats.died += 1;
      delete state.plants[i];
      continue;
    }
    for (const e of r.events) report.events.push({ tile: i, sp: pl.sp, kind: e });
    if (!wasRipe && pl.p >= 1) report.ripened.push({ tile: i, sp: pl.sp });
    if (before[k] != null && SPECIES[pl.sp].bloom && pl.p >= SPECIES[pl.sp].bloom[0] && before[k] < SPECIES[pl.sp].bloom[0]) {
      state.stats.bloomed[pl.sp] = (state.stats.bloomed[pl.sp] ?? 0) + 1;
    }
  }
  // the night's verdict per bed: stage changes, health swings and where the soil ended up against each crop's ideal band
  report.rain = wToday.rain;
  for (const [k, e] of Object.entries(eve)) {
    const pl = state.plants[k]; if (!pl) continue;
    const sp = SPECIES[pl.sp], st = stageOf(sp, pl.p).name, t = state.tiles[k];
    if (st !== e.stage) report.grown.push({ tile: Number(k), sp: pl.sp, from: e.stage, to: st, pFrom: e.p, pTo: pl.p });
    if (pl.health - e.health < -0.1) report.hurt.push({ tile: Number(k), sp: pl.sp, from: e.health, to: pl.health });
    else if (pl.health - e.health > 0.1) report.recovered.push({ tile: Number(k), sp: pl.sp, from: e.health, to: pl.health });
    const band = (m) => (m < sp.moist[1] ? 'dry' : m > sp.moist[2] ? 'wet' : 'ideal');
    report.soil[band(e.m)].before++; report.soil[band(t.m)].after++;
    report.soil.surfaceBefore += e.m; report.soil.surfaceAfter += t.m; report.soil.deepBefore += e.d; report.soil.deepAfter += t.d; report.soil.n++;
  }
  recordDay(state, wToday);
  // Weeds creep back; mulch smothers them and slowly breaks down.
  for (const i of PLOT_TILES) {
    const t = state.tiles[i];
    if (!t || !t.prep) continue;
    t.weeds = clamp(t.weeds + (t.mulch > 0 ? 0.01 : 0.07) * (0.6 + hash01(state.seed, today, i)), 0, 1);
    if (t.mulch > 0) t.mulch = Math.max(0, t.mulch - 0.12);
    if (state.plants[i]) t.n = clamp(t.n + 0.012, 0, 1); // slow soil biology refills nutrients
    if (!state.plants[i]) t.n = clamp(t.n + 0.02, 0, 1);
  }
  // Water: the reservoir recharges from the spring catchment; unspent gate flow was already drawn.
  state.reservoir.level = clamp(state.reservoir.level + reservoirRecharge(seasonOf(today)), 0, state.reservoir.cap);
  state.energy = ENERGY_MAX;
  state.can.water = state.can.cap;
  expireOrders(state);
  state.day += 1;
  offerOrders(state);
  const w2 = weatherOf(state.seed, state.day);
  report.tomorrow = w2;
  report.newSeason = seasonOf(state.day) !== seasonOf(today) ? SEASONS[seasonOf(state.day)] : null;
  report.moneyDelta = state.money - report.startMoney;
  state.dayStart = { money: state.money, deliveries: state.stats.deliveries, harvested: state.stats.harvested };
  for (const [k, p] of Object.entries(state.plants)) if (p.p >= 1) report.harvestable.push({ tile: Number(k), sp: p.sp });
  if (state.day > FESTIVAL_DAY && state.status === 'playing') finishCampaign(state);
  return report;
}

// Grand Bloom Festival: judged on real achievements. Each category is 0..1 and the stars come from the weighted sum.
export function festivalScore(state) {
  const species = Object.keys(state.stats.grown).length;
  const blooms = Object.keys(state.stats.bloomed).length;
  const orders = state.orders.filter((o) => o.done).length;
  const totalOrders = Math.max(1, state.orders.length);
  const live = Object.values(state.plants);
  const bloomingNow = live.filter((p) => SPECIES[p.sp].bloom && p.p >= SPECIES[p.sp].bloom[0]).length;
  const cats = [
    { id: 'diversity', label: 'Biodiversity', value: clamp(species / 12, 0, 1), text: `${species} species harvested` },
    { id: 'bloom', label: 'Bloom', value: clamp((blooms / 7 + bloomingNow / 18) / 2 + 0.1 * (blooms >= 5), 0, 1), text: `${blooms} species bloomed, ${bloomingNow} in flower now` },
    { id: 'orders', label: 'Orders', value: orders / totalOrders, text: `${orders} of ${totalOrders} orders delivered` },
    { id: 'health', label: 'Garden health', value: live.length ? live.reduce((s, p) => s + p.health, 0) / live.length : 0, text: `${live.length} plants alive, ${state.stats.died} lost` },
    { id: 'rep', label: 'Reputation', value: clamp(state.rep / 40, 0, 1), text: `${state.rep} reputation` },
  ];
  const score = cats.reduce((s, c) => s + c.value, 0) / cats.length;
  const stars = score > 0.78 ? 3 : score > 0.55 ? 2 : score > 0.3 ? 1 : 0;
  return { cats, score, stars, title: stars === 3 ? 'Botanical Sanctuary' : stars === 2 ? 'Flourishing Garden' : stars === 1 ? 'Recovering Garden' : 'Overgrown Plot' };
}

export function finishCampaign(state) {
  state.status = 'won';
  state.festival = festivalScore(state);
  say(state, 'festival', `The Grand Bloom Festival opens: ${state.festival.title}, ${state.festival.stars} stars.`);
}

export function continueGarden(state) {
  state.status = 'free';
}

// Cloned fast-forward: predicts what will ripen and which orders will be made. Estimates only (a player may change plans).
export function forecast(state, days) {
  const sim = JSON.parse(JSON.stringify({ ...state, diary: undefined })); // the forecast does not need the history
  const ripe = {};
  const reports = [];
  for (let d = 0; d < days; d++) {
    if (sim.status !== 'playing' && sim.status !== 'free') break;
    const r = advanceDay(sim);
    reports.push(r);
    for (const x of r.ripened) if (ripe[x.tile] == null) ripe[x.tile] = { sp: x.sp, inDays: d + 1 };
  }
  return { ripe, reports, final: sim };
}

// Tomorrow's soil if tonight's rules run with the given gate settings: a clone is advanced one day, the real state is untouched.
export function tomorrowSoil(state, gates = null) {
  const sim = JSON.parse(JSON.stringify({ ...state, diary: undefined }));
  if (gates) Object.assign(sim.gates, gates);
  advanceDay(sim);
  return sim.tiles;
}

export const seasonName = (day) => SEASONS[seasonOf(day)];
export { openOrders };

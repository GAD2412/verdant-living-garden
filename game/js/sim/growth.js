// Daily plant physiology. A plant's health is the minimum of how well each condition fits its species;
// growth speed is health times the temperature fit; the reason for any shortfall is recorded so the herbarium can explain it.

import { SPECIES, ROOT, fit4, isBlooming } from './species.js';
import { tileTemp, tileNight } from './microclimate.js';
import { clamp } from './rng.js';

export function conditions(state, micro, weather, i) {
  const pl = state.plants[i];
  const sp = SPECIES[pl.sp];
  const t = state.tiles[i];
  const m = micro[i];
  const seasonLight = weather.sun;
  const light = clamp(m.light * (0.35 + 0.65 * seasonLight) * (state.tiles[i].net ? 0.94 : 1), 0, 1.1);
  const temp = tileTemp(micro, i, weather);
  const fits = {
    water: fit4(t.m, [sp.moist[0], sp.moist[1], sp.moist[2], sp.moist[3] + 0.12]), // waterlogging bites gradually
    light: fit4(light, sp.light),
    heat: fit4(temp, sp.temp),
    soil: clamp(0.35 + t.n * 1.3, 0, 1),
  };
  return { temp, light, moisture: t.m, nutrients: t.n, fits, weedPenalty: t.weeds * 0.25 };
}

export const CAUSE_TEXT = {
  water: (c, sp) => (c.moisture < sp.moist[1] ? 'too dry' : 'waterlogged'),
  light: (c, sp) => (c.light < sp.light[1] ? 'too shaded' : 'too much sun'),
  heat: (c, sp) => (c.temp < sp.temp[1] ? 'too cold' : 'too hot'),
  soil: () => 'poor soil nutrients',
};

// Advances one plant by one day. Returns what happened so the caller can play feedback and the log.
export function growPlant(state, micro, weather, i) {
  const pl = state.plants[i];
  const sp = SPECIES[pl.sp];
  const t = state.tiles[i];
  const c = conditions(state, micro, weather, i);
  let worst = 'water', worstV = c.fits.water;
  for (const k of ['light', 'heat', 'soil']) if (c.fits[k] < worstV) { worst = k; worstV = c.fits[k]; }
  const night = tileNight(micro, i, weather);
  const frostHit = night < Math.min(sp.temp[0] + 1, 2) && !micro[i].safe && !(t.cover); // tender crops go at a light frost, never at a merely cool night
  const waterlog = t.m > sp.moist[3];
  let health = clamp(worstV - c.weedPenalty - pl.pests * 0.35, 0, 1);
  const events = [];
  if (frostHit) { health *= 0.4; pl.damage += 0.18; events.push('frost'); }
  if (waterlog) { pl.rot += 0.12 * (t.m - sp.moist[3] + 0.2) * 5; events.push('waterlog'); }
  else pl.rot = Math.max(0, pl.rot - 0.05);
  if (pl.rot > 0.5) health *= 0.6;
  // Stress accumulates when health stays low and recovers when conditions are good.
  if (health < 0.35) pl.damage += 0.1 * (0.35 - health) / 0.35 + 0.02; else pl.damage = Math.max(0, pl.damage - 0.03);
  pl.health = health;
  pl.cause = health < 0.8 ? (frostHit ? 'frost' : pl.pests > 0.3 ? 'pests' : pl.rot > 0.3 ? 'rot' : c.weedPenalty > 0.12 && worstV > 0.8 ? 'weeds' : worst) : null;
  pl.cond = c;
  const speed = (0.3 + 0.7 * health) * (0.35 + 0.65 * fit4(c.temp, sp.temp) ** 0.5) * (1 + (pl.boost ?? 0)); // poor conditions slow growth; only neglect kills
  const ripe = pl.p >= 1;
  if (!ripe) {
    pl.p = clamp(pl.p + (speed / sp.grow) * (pl.age === 0 ? 0.5 : 1), 0, 1);
    pl.growth = speed;
    t.n = clamp(t.n - sp.feed * Math.min(1, speed * 1.3), 0, 1);
  } else pl.over = (pl.over ?? 0) + 1; // ripe produce left on the plant slowly spoils
  pl.age += 1;
  pl.boost = 0;
  t.m = clamp(t.m - dailyLoss(state, weather, micro[i], t) - sp.thirst * (ripe ? 0.4 : 1), 0, 1.2);
  if (pl.damage >= 1) { events.push('died'); return { died: true, events }; }
  if (pl.over > 4 && sp.kind !== 'flower' && sp.kind !== 'tree') { events.push('rotted'); return { died: true, events, rotted: true }; }
  return { events };
}

// Evaporation: warmer, sunnier, windier and bare soils lose more; mulch and shade save water; rain tops up.
export function dailyLoss(state, weather, micro, t) {
  const heat = clamp((weather.temp - 8) / 22, 0.1, 1.4);
  const base = 0.045 + 0.09 * heat * weather.sun + 0.03 * weather.wind;
  const shade = 1 - 0.4 * micro.shade;
  const mulch = t.mulch > 0 ? 0.45 : 1;
  const drain = Math.max(0, t.m - 0.8) * 0.4; // soil that is already saturated sheds the excess
  return base * shade * mulch + drain;
}

export function rainfall(state, weather, micro) {
  if (weather.rain <= 0) return;
  for (const [k, t] of Object.entries(state.tiles)) {
    if (!t || !t.prep) continue;
    if (micro[k]?.greenhouse) continue;
    t.m = clamp(t.m + weather.rain * 0.2, 0, 1.2);
  }
  state.reservoir.level = Math.min(state.reservoir.cap, state.reservoir.level + weather.rain * 14);
}

export { isBlooming };

// Living soil: each night surface water soaks into the deep layer, and the deep layer wicks back up toward a drier surface.
// Water only moves between the two layers (nothing is created); what the deep layer cannot hold stays on the surface.
export function soakNight(state, micro) {
  for (const k of Object.keys(state.tiles)) {
    const t = state.tiles[k];
    if (!t || !t.prep) continue;
    const soak = Math.min(Math.max(0, t.m - 0.3) * 0.2, 1 - t.d);
    t.m -= soak; t.d += soak;
    const wick = Math.max(0, t.d - t.m) * 0.1;
    t.m += wick; t.d -= wick;
    t.d = Math.max(0, t.d * 0.9 - (t.mulch > 0 ? 0.008 : 0.016)); // water below the roots drains away (10% a night) and a little evaporates
  }
}

// Deep roots drink from the deep layer when the surface is below their comfort level (moved, not created).
export function rootDraw(state, i) {
  const t = state.tiles[i], sp = SPECIES[state.plants[i].sp];
  const pull = Math.min(t.d * 0.8, Math.max(0, sp.moist[1] - t.m)) * (ROOT[state.plants[i].sp] ?? 0.4);
  t.m += pull; t.d -= pull;
  return pull;
}

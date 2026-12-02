// Seasons and weather. Every day's weather is a pure function of (seed, day), so the calendar can show tomorrow's
// weather exactly and look further ahead only as honestly labelled estimates.

import { hash01, clamp } from './rng.js';

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_DAYS = 12;
export const YEAR_DAYS = SEASON_DAYS * 4;
export const seasonOf = (day) => Math.floor(((day - 1) % YEAR_DAYS) / SEASON_DAYS);
export const dayInSeason = (day) => ((day - 1) % SEASON_DAYS) + 1;

const SUN_BASE = [0.85, 1.0, 0.8, 0.6];
const RAIN_CHANCE = [0.35, 0.15, 0.4, 0.25];
const RECHARGE = [9, 5, 7, 5];

// A spell is a 2-3 day event placed inside a six-day block.
function spellFor(seed, day) {
  const block = Math.floor((day - 1) / 6);
  if (hash01(seed, block, 11) > 0.6) return null;
  const season = seasonOf(block * 6 + 1);
  const pick = hash01(seed, block, 12);
  const types = [
    ['storm', 'rainy', 'coldSnap'],
    ['heatwave', 'drought', 'storm'],
    ['rainy', 'storm', 'coldSnap'],
    ['coldSnap', 'storm', 'coldSnap'],
  ][season];
  const type = types[Math.floor(pick * 3)];
  const start = block * 6 + 1 + Math.floor(hash01(seed, block, 13) * 3);
  const len = 2 + Math.floor(hash01(seed, block, 14) * 2);
  return day >= start && day < start + len ? type : null;
}

const LABELS = { storm: 'Storm', rainy: 'Rainy spell', coldSnap: 'Cold snap', heatwave: 'Heatwave', drought: 'Dry spell' };

// Mean temperature (C) at anchor days, eased between them: a cool spring, a hot mid-summer, a sharp autumn, a frosty winter.
const TEMP_ANCHORS = [[1, 11], [12, 17], [20, 25], [26, 26], [36, 10], [42, 4], [48, 8]];
function seasonalTemp(d) {
  for (let k = 1; k < TEMP_ANCHORS.length; k++) {
    const [d1, t1] = TEMP_ANCHORS[k];
    if (d > d1) continue;
    const [d0, t0] = TEMP_ANCHORS[k - 1], u = (d - d0) / (d1 - d0);
    return t0 + (t1 - t0) * u * u * (3 - 2 * u);
  }
  return TEMP_ANCHORS.at(-1)[1];
}

export function weatherOf(seed, day) {
  const season = seasonOf(day);
  const baseT = seasonalTemp(((day - 1) % YEAR_DAYS) + 1);
  const event = spellFor(seed, day);
  let temp = baseT + (hash01(seed, day, 1) - 0.5) * 5;
  let rain = hash01(seed, day, 2) < RAIN_CHANCE[season] ? 0.3 + 0.7 * hash01(seed, day, 3) : 0;
  let cloud = hash01(seed, day, 4) * 0.25;
  let wind = 0.25 + 0.5 * hash01(seed, day, 5);
  if (event === 'heatwave') { temp += 7; rain = 0; cloud = 0; }
  if (event === 'drought') { rain = 0; cloud = 0; temp += 2; }
  if (event === 'coldSnap') { temp -= 7; cloud *= 0.5; }
  if (event === 'rainy') { rain = Math.max(rain, 0.6); cloud = 0.4; }
  if (event === 'storm') { rain = Math.max(rain, 0.9); wind = 1; cloud = 0.5; }
  const sun = clamp(SUN_BASE[season] * (1 - cloud) * (rain > 0.5 ? 0.8 : 1), 0.2, 1);
  const nightMin = temp - 6 - hash01(seed, day, 6) * 2;
  return {
    day, season, temp: round1(temp), nightMin: round1(nightMin), rain: round2(rain), sun: round2(sun), wind: round2(wind), event,
    label: event ? LABELS[event] : rain > 0.5 ? 'Rain' : rain > 0 ? 'Showers' : sun > 0.8 ? 'Sunny' : 'Cloudy',
    frost: nightMin < 0,
  };
}

// Tomorrow is exact. Beyond that the calendar shows ranges that widen with distance, flagged as estimates.
export function forecastFor(seed, today, ahead) {
  const w = weatherOf(seed, today + ahead);
  if (ahead <= 1) return { ...w, estimate: false, tempLo: w.temp, tempHi: w.temp, rainChance: w.rain > 0 ? 1 : 0 };
  const err = (hash01(seed, today + ahead, 90 + ahead) - 0.5) * ahead * 1.6;
  const spread = ahead * 1.2;
  const rainChance = clamp((w.rain > 0 ? 0.62 : 0.2) + (hash01(seed, today, 91 + ahead) - 0.5) * 0.3, 0.05, 0.95);
  return { ...w, estimate: true, tempLo: round1(w.temp + err - spread), tempHi: round1(w.temp + err + spread), rainChance: round2(rainChance) };
}

export const reservoirRecharge = (season) => RECHARGE[season];
const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;

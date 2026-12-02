// Microclimate per growing tile: shade from trees and buildings, greenhouse warmth and frost cover, pond humidity.
// Cheap spatial rules, recomputed each day and after planting or removing a tree.

import { SPECIES } from './species.js';
import { KIND, PLOT_TILES, xyOf, nearPond, idx, W, H } from './layout.js';
import { clamp } from './rng.js';

const SHADOW = (() => { const l = Math.hypot(0.6, -1); return [0.6 / l, -1 / l]; })();
const POND_DIST = new Map(PLOT_TILES.map((i) => [i, nearPond(i)]));

function shadeSources(state) {
  const out = [];
  for (let i = 0; i < W * H; i++) {
    const [x, y] = xyOf(i);
    if (KIND[i] === 'T') out.push({ x, y, h: 3, strength: 0.55, width: 1.1, name: 'a large tree' });
    if (KIND[i] === 'H') out.push({ x, y, h: 2.2, strength: 0.5, width: 0.7, name: 'the cottage' });
  }
  for (const [k, pl] of Object.entries(state.plants)) {
    const sp = SPECIES[pl.sp];
    const [x, y] = xyOf(Number(k));
    if (sp.kind === 'tree') out.push({ x, y, h: 0.8 + 3 * pl.p, strength: 0.15 + 0.5 * pl.p, width: 0.5 + 0.7 * pl.p, name: 'an apple tree' });
    if (pl.sp === 'sunflower' && pl.p > 0.4) out.push({ x, y, h: 0.6 + 1.6 * pl.p, strength: 0.18, width: 0.35, name: 'a tall sunflower' });
  }
  return out;
}

export function computeMicro(state) {
  const sources = shadeSources(state);
  const micro = {};
  for (const i of PLOT_TILES) {
    const [x, y] = xyOf(i);
    let shade = 0;
    const by = [];
    for (const s of sources) {
      const dx = x - s.x, dy = y - s.y;
      if (dx === 0 && dy === 0) continue;
      const along = dx * SHADOW[0] + dy * SHADOW[1];
      const perp = Math.abs(dx * SHADOW[1] - dy * SHADOW[0]);
      const len = 1.5 * s.h;
      let amount = 0;
      if (along > 0 && along <= len && perp <= s.width + 0.5) amount = s.strength * (1 - along / len) * (perp <= s.width ? 1 : 0.5);
      else if (Math.hypot(dx, dy) <= s.width + 0.3 && s.h > 1.5) amount = s.strength * 0.5;
      if (amount > 0.03) { shade += amount; by.push(s.name); }
    }
    shade = clamp(shade, 0, 0.85);
    const inGreenhouse = KIND[i] === 'g';
    const pondD = POND_DIST.get(i);
    const pond = clamp(1 - (pondD - 1) / 1.8, 0, 1) * (pondD < 3.5 ? 1 : 0);
    const heater = state.upgrades.heater ? 3 : 0;
    micro[i] = {
      shade,
      shadeBy: [...new Set(by)],
      light: (1 - shade) * (inGreenhouse ? 0.92 : 1),
      tempOff: inGreenhouse ? 7 + heater : 0,
      nightOff: inGreenhouse ? 9 + heater : 0,
      safe: inGreenhouse,
      covered: inGreenhouse,
      pond,
      pondD,
      greenhouse: inGreenhouse,
    };
  }
  return micro;
}

// Temperature a plant on tile i feels today: weather plus the tile's own offsets (shade cools, pond moderates).
export function tileTemp(micro, i, weather) {
  const m = micro[i];
  let t = weather.temp + m.tempOff;
  if (weather.temp > 20) t -= 2.5 * m.shade;
  t += m.pond * (weather.temp > 18 ? -1.5 : 1);
  return t;
}
export function tileNight(micro, i, weather) {
  const m = micro[i];
  return weather.nightMin + m.nightOff + m.pond * 1.5;
}

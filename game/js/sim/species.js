// Plant species data and the pure rules that read it: condition fit curves, growth stages, prices.
// Ranges are [min, idealLow, idealHigh, max]: fit is 1 inside the ideal band and falls linearly to 0 at the outer ends.

import { clamp } from './rng.js';

export const STAGES = ['seed', 'sprout', 'leafy', 'bud', 'flower', 'fruit'];

export function fit4(v, [a, b, c, d]) {
  if (v <= a || v >= d) return 0;
  if (v < b) return (v - a) / (b - a);
  if (v > c) return (d - v) / (d - c);
  return 1;
}

// Species fields:
//   grow      days to ripe at full health and ideal temperature
//   temp / moist / light   fit ranges (soil moisture 0..1, light 0..1 after shade and season)
//   thirst / feed          moisture and nutrient drawn per day while growing
//   poll      0..1 share of the harvest that depends on pollination; attracts 0..1 how strongly blooms draw pollinators
//   bloom     [from, to] growth progress of the flowering window (null: no visible bloom)
//   regrow    progress the plant returns to after harvest (null: harvest removes the plant)
//   pest      0..1 aphid susceptibility; habitat: blooms shelter ladybugs
export const SPECIES = {
  carrot: { name: 'Carrot', latin: 'Daucus carota', kind: 'root', grow: 8, temp: [0, 9, 22, 30], moist: [0.25, 0.4, 0.65, 0.85], light: [0.4, 0.65, 1, 1.1], thirst: 0.05, feed: 0.03, poll: 0, attracts: 0, bloom: null, yield: 3, price: 5, seed: 3, regrow: null, pest: 0.3, season: 'Spring, autumn', tip: 'Roots swell underground: even moisture, no waterlogging.' },
  radish: { name: 'Radish', latin: 'Raphanus sativus', kind: 'root', grow: 5, temp: [0, 8, 20, 28], moist: [0.3, 0.45, 0.7, 0.9], light: [0.35, 0.55, 1, 1.1], thirst: 0.05, feed: 0.025, poll: 0, attracts: 0, bloom: null, yield: 2, price: 4, seed: 2, regrow: null, pest: 0.2, season: 'Spring, autumn, winter indoors', tip: 'The fastest crop. Good for early orders and cool greenhouse beds.' },
  lettuce: { name: 'Lettuce', latin: 'Lactuca sativa', kind: 'leaf', grow: 6, temp: [0, 8, 18, 26], moist: [0.4, 0.55, 0.8, 0.95], light: [0.3, 0.5, 0.85, 1.0], thirst: 0.06, feed: 0.035, poll: 0, attracts: 0, bloom: null, yield: 2, price: 6, seed: 3, regrow: null, pest: 0.6, season: 'Spring, autumn', tip: 'Bolts and sulks in summer heat. Aphids love it.' },
  cabbage: { name: 'Cabbage', latin: 'Brassica oleracea', kind: 'leaf', grow: 11, temp: [-2, 8, 20, 28], moist: [0.4, 0.55, 0.8, 0.95], light: [0.4, 0.6, 1, 1.1], thirst: 0.07, feed: 0.055, poll: 0, attracts: 0, bloom: null, yield: 1, price: 18, seed: 5, regrow: null, pest: 0.5, season: 'Autumn, early spring', tip: 'A heavy feeder: compost the bed first. Hardy in light frost.' },
  tomato: { name: 'Tomato', latin: 'Solanum lycopersicum', kind: 'fruit', grow: 13, temp: [8, 18, 28, 36], moist: [0.35, 0.5, 0.7, 0.85], light: [0.6, 0.8, 1, 1.1], thirst: 0.085, feed: 0.05, poll: 0.5, attracts: 0.3, bloom: [0.45, 0.7], yield: 5, price: 8, seed: 6, regrow: 0.62, pest: 0.4, season: 'Summer', tip: 'Fruit set needs pollinators. Keeps fruiting after the first picking.' },
  strawberry: { name: 'Strawberry', latin: 'Fragaria x ananassa', kind: 'fruit', grow: 10, temp: [2, 12, 24, 32], moist: [0.4, 0.55, 0.75, 0.9], light: [0.45, 0.65, 1, 1.1], thirst: 0.07, feed: 0.04, poll: 0.7, attracts: 0.4, bloom: [0.45, 0.7], yield: 4, price: 7, seed: 6, regrow: 0.6, pest: 0.4, season: 'Spring, early summer', tip: 'Heavily pollinator-dependent. Mulch keeps the berries clean and the soil cool.' },
  pumpkin: { name: 'Pumpkin', latin: 'Cucurbita pepo', kind: 'fruit', grow: 15, temp: [8, 17, 28, 36], moist: [0.35, 0.5, 0.75, 0.9], light: [0.6, 0.8, 1, 1.1], thirst: 0.09, feed: 0.06, poll: 0.85, attracts: 0.35, bloom: [0.5, 0.72], yield: 2, price: 22, seed: 7, regrow: null, pest: 0.2, season: 'Summer', tip: 'A thirsty sprawler. Almost no pumpkins without bees.' },
  pea: { name: 'Sugar Pea', latin: 'Pisum sativum', kind: 'climber', grow: 9, temp: [-2, 8, 18, 26], moist: [0.35, 0.5, 0.7, 0.9], light: [0.4, 0.6, 1, 1.1], thirst: 0.06, feed: 0.01, poll: 0.2, attracts: 0.25, bloom: [0.45, 0.65], yield: 6, price: 3, seed: 3, regrow: 0.55, pest: 0.3, season: 'Spring, autumn', tip: 'Climbs a trellis for full yield, and feeds the soil with nitrogen as it grows.' },
  sunflower: { name: 'Sunflower', latin: 'Helianthus annuus', kind: 'flower', grow: 12, temp: [8, 17, 30, 38], moist: [0.2, 0.35, 0.6, 0.8], light: [0.7, 0.85, 1, 1.1], thirst: 0.06, feed: 0.04, poll: 0, attracts: 0.9, bloom: [0.7, 1], yield: 1, price: 14, seed: 3, regrow: null, pest: 0.15, season: 'Summer', tip: 'Pollinator magnet. Tolerates dry soil, hates shade.' },
  lavender: { name: 'Lavender', latin: 'Lavandula angustifolia', kind: 'flower', grow: 10, temp: [-8, 5, 28, 38], moist: [0.1, 0.2, 0.4, 0.55], light: [0.6, 0.8, 1, 1.1], thirst: 0.03, feed: 0.015, poll: 0, attracts: 1, habitat: true, bloom: [0.65, 1], yield: 2, price: 12, seed: 5, regrow: 0.5, pest: 0.05, season: 'Spring to autumn', tip: 'Drowns in wet soil: keep it away from open gates. Shelters ladybugs.' },
  tulip: { name: 'Tulip', latin: 'Tulipa gesneriana', kind: 'flower', grow: 8, temp: [-6, 4, 16, 24], moist: [0.3, 0.45, 0.7, 0.9], light: [0.4, 0.6, 1, 1.1], thirst: 0.05, feed: 0.03, poll: 0, attracts: 0.6, bloom: [0.7, 1], yield: 2, price: 11, seed: 4, regrow: null, pest: 0.25, season: 'Spring, winter indoors', tip: 'Early nectar for the first pollinators of spring.' },
  rose: { name: 'Rose', latin: 'Rosa gallica', kind: 'flower', grow: 14, temp: [-4, 10, 24, 32], moist: [0.35, 0.5, 0.7, 0.85], light: [0.55, 0.7, 1, 1.1], thirst: 0.065, feed: 0.045, poll: 0, attracts: 0.8, habitat: true, bloom: [0.65, 1], yield: 2, price: 20, seed: 8, regrow: 0.6, pest: 0.6, season: 'Spring to autumn', tip: 'Valuable and aphid-prone. Ladybugs are its best friend.' },
  fern: { name: 'Shade Fern', latin: 'Dryopteris filix-mas', kind: 'shade', grow: 9, temp: [0, 10, 22, 28], moist: [0.5, 0.65, 0.9, 1.0], light: [0.1, 0.2, 0.55, 0.75], thirst: 0.05, feed: 0.02, poll: 0, attracts: 0, bloom: null, yield: 3, price: 6, seed: 4, regrow: 0.5, pest: 0.05, season: 'Spring to autumn', tip: 'Wants shade and damp soil. Scorches in full sun.' },
  apple: { name: 'Apple Tree', latin: 'Malus domestica', kind: 'tree', grow: 24, temp: [-12, 6, 24, 34], moist: [0.3, 0.45, 0.7, 0.85], light: [0.6, 0.8, 1, 1.1], thirst: 0.07, feed: 0.03, poll: 0.8, attracts: 0.55, bloom: [0.5, 0.7], yield: 8, price: 6, seed: 12, regrow: 0.62, pest: 0.3, season: 'Fruits in autumn', tip: 'Slow, then generous. Its growing canopy shades the beds beside it.' },
  moonpetal: { name: 'Moonpetal Lily', latin: 'Nymphaea lunaris', kind: 'rare', grow: 12, temp: [8, 14, 24, 30], moist: [0.7, 0.8, 1, 1.1], light: [0.3, 0.5, 0.9, 1.0], thirst: 0.04, feed: 0.02, poll: 0, attracts: 1, habitat: true, bloom: [0.6, 1], yield: 1, price: 60, seed: 20, regrow: null, pest: 0, rare: true, season: 'Summer', needs: 'pond', tip: 'Rare. Grows only within two tiles of the pond, where the damp air keeps its soil wet.' },
  emberGourd: { name: 'Ember Gourd', latin: 'Cucurbita ignea', kind: 'rare', grow: 16, temp: [14, 22, 34, 40], moist: [0.45, 0.6, 0.8, 0.9], light: [0.7, 0.85, 1, 1.1], thirst: 0.08, feed: 0.06, poll: 0.9, attracts: 0.4, bloom: [0.5, 0.72], yield: 2, price: 70, seed: 22, regrow: null, pest: 0.1, rare: true, season: 'Heat only', needs: 'greenhouse', tip: 'Rare. Needs real warmth, so it only thrives in the greenhouse, and it needs bees inside.' },
};

export const SPECIES_IDS = Object.keys(SPECIES);
export const SHOP_SEEDS = SPECIES_IDS.filter((id) => !SPECIES[id].rare);

export function bloomRange(sp) {
  return sp.bloom ?? null;
}

// Where a plant is in its life: stage name plus 0..1 progress inside the stage.
export function stageOf(sp, p) {
  const b = sp.bloom;
  const bud = b ? Math.max(0.3, b[0] - 0.12) : 0.8;
  const bounds = b ? [0.06, 0.22, bud, b[0], b[1]] : [0.06, 0.22, 0.8, 0.8, 0.8];
  const names = ['seed', 'sprout', 'leafy', 'bud', 'flower', 'fruit'];
  let lo = 0;
  for (let i = 0; i < bounds.length; i++) {
    if (p < bounds[i]) return { name: names[i], t: clamp((p - lo) / Math.max(0.001, bounds[i] - lo), 0, 1) };
    lo = bounds[i];
  }
  return { name: p >= 1 ? 'ripe' : 'fruit', t: clamp((p - lo) / Math.max(0.001, 1 - lo), 0, 1) };
}

export const isBlooming = (sp, p) => !!sp.bloom && p >= sp.bloom[0] && p < sp.bloom[1] + (sp.bloom[1] >= 1 ? 1 : 0);
export const EARLY_P = 0.8;

// How deep the roots reach: 0 shallow (surface moisture only) .. 1 deep (draws on the stored deep moisture, up to its comfort level, when the surface dries).
export const ROOT = { lettuce: 0.2, radish: 0.2, strawberry: 0.25, fern: 0.25, pea: 0.3, moonpetal: 0.2, carrot: 0.6, cabbage: 0.5, tulip: 0.45, rose: 0.7, tomato: 0.85, pumpkin: 0.8, emberGourd: 0.8, sunflower: 1, lavender: 1, apple: 1 };

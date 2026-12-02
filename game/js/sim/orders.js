// Customer orders: a fixed, bounded schedule across the year. Delivering takes harvest from the inventory, so it is
// conserved; quality above the order's minimum earns a bonus. Missing a deadline costs reputation.

import { SPECIES } from './species.js';
import { harvestCount, harvestQuality, takeHarvest, say } from './garden.js';
import { seasonOf, SEASONS } from './weather.js';

// day offered, deadline day, customer, item, qty, minimum quality, coin reward, reputation reward, bonus seeds
export const ORDER_BOOK = [
  [1, 10, 'Mira the cook', 'radish', 4, 0.4, 24, 2, ['emberGourd', 1]],
  [3, 12, 'Old Bram', 'lettuce', 4, 0.45, 38, 2, null],
  [4, 17, 'Cottage tea room', 'tulip', 3, 0.5, 60, 3, ['moonpetal', 1]],
  [8, 22, 'Greengrocer Ilse', 'pea', 8, 0.45, 40, 2, null],
  [9, 42, 'Orchard cooperative', 'apple', 10, 0.5, 120, 4, null],
  [11, 27, 'Pie festival', 'strawberry', 6, 0.55, 95, 4, ['pumpkin', 1]],
  [14, 32, 'Hotel Lindenhof', 'tomato', 8, 0.5, 90, 3, null],
  [18, 33, 'Lavender soap guild', 'lavender', 4, 0.55, 110, 4, ['lettuce', 3]],
  [22, 38, 'Sunrise bakery', 'sunflower', 3, 0.5, 80, 3, null],
  [24, 44, 'Harvest market', 'pumpkin', 3, 0.5, 140, 5, ['emberGourd', 1]],
  [30, 44, 'Winter feast', 'cabbage', 3, 0.5, 90, 3, null],
  [32, 47, 'Botanical society', 'rose', 4, 0.55, 180, 5, null],
  [34, 47, 'Fern society', 'fern', 4, 0.55, 90, 3, null],
];

export function offerOrders(state) {
  for (const [offered, due, who, item, qty, minQ, coin, rep, bonus] of ORDER_BOOK) {
    if (offered !== state.day) continue;
    state.orders.push({ id: `o${offered}`, who, item, qty, minQ, coin, rep, bonus, due, offered, done: false, failed: false });
    say(state, 'order', `${who} wants ${qty} ${SPECIES[item].name.toLowerCase()} by day ${due}.`);
  }
}

export function expireOrders(state) {
  for (const o of state.orders) {
    if (o.done || o.failed || state.day <= o.due) continue;
    o.failed = true;
    state.rep = Math.max(0, state.rep - 1);
    say(state, 'order', `${o.who}'s order was not delivered in time.`);
  }
}

export const canDeliver = (state, o) =>
  !o.done && !o.failed && harvestCount(state, o.item) >= o.qty && harvestQuality(state, o.item) >= o.minQ;

export function deliver(state, id) {
  const o = state.orders.find((x) => x.id === id);
  if (!o || o.done || o.failed) return { ok: false, reason: 'no such open order' };
  if (harvestCount(state, o.item) < o.qty) return { ok: false, reason: `need ${o.qty} ${SPECIES[o.item].name.toLowerCase()}` };
  const q = harvestQuality(state, o.item);
  if (q < o.minQ) return { ok: false, reason: 'quality too low' };
  takeHarvest(state, o.item, o.qty);
  const bonus = q >= o.minQ + 0.25 ? 1.2 : 1;
  const coin = Math.round(o.coin * bonus);
  o.done = true; o.quality = q;
  state.money += coin; state.rep += o.rep; state.stats.deliveries += 1; state.stats.earned += coin;
  if (o.bonus) state.seeds[o.bonus[0]] = (state.seeds[o.bonus[0]] ?? 0) + o.bonus[1];
  if (o.bonus) state.discovered[o.bonus[0]] = true;
  say(state, 'order', `Delivered to ${o.who}: +${coin} coins, +${o.rep} reputation.`);
  return { ok: true, coin, rep: o.rep, bonus: o.bonus, quality: q };
}

export const openOrders = (state) => state.orders.filter((o) => !o.done && !o.failed);
export const orderSeason = (o) => SEASONS[seasonOf(o.offered)];

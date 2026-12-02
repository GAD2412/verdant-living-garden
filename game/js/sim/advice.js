// Gardening advice computed from the live state and the real rules: the one-line headline of the day, the next sensible action
// for one bed, and the ripening estimate of every plant. Nothing is hard-coded to look favourable: with nothing to do it says so.
// Beyond tomorrow the weather is an estimate, and ripening dates come from a cloned fast-forward (forecast), so they are labelled "about".

import { SPECIES } from './species.js';
import { forecastFor } from './weather.js';
import { openOrders, forecast } from './game.js';
import { harvestCount } from './garden.js';

const pc = (v) => Math.round(v * 100) + '%';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// Days until each planted tile ripens, looking 16 days ahead: { tile: { sp, inDays } }. Cached per day, plant count and energy.
let ripeKey = '', ripeVal = {};
export function ripeIn(state) {
  const key = [state.day, Object.keys(state.plants).length, state.energy, state.can.water].join('|');
  if (key !== ripeKey) { ripeKey = key; ripeVal = forecast(state, 16).ripe; }
  return ripeVal;
}

// What to do next with one planted bed. micro is optional (computeMicro): it says whether the bed is under glass.
export function nextAction(state, i, micro = null) {
  const pl = state.plants[i], t = state.tiles[i];
  if (!pl || !t) return null;
  const sp = SPECIES[pl.sp], tmr = forecastFor(state.seed, state.day, 1);
  if (pl.p >= 1) return { act: 'harvest', text: 'Ripe: harvest it now' };
  if (tmr.frost && sp.temp[0] > -1 && !micro?.[i]?.safe) return { act: 'harvest', text: `Frost tomorrow (${tmr.nightMin.toFixed(0)}°C): ${pl.p >= 0.8 ? 'pick it early' : 'net it or move it under glass'}` };
  if (pl.pests > 0.3) return { act: 'pest', text: 'Pick the pests off before they spread' };
  if (t.m < sp.moist[1] - 0.03) return tmr.rain > 0.5
    ? { act: 'wait', text: `Dry (${pc(t.m)}) but rain tomorrow will water it` }
    : { act: 'water', text: `Water it: ${pc(t.m)} is under its ${pc(sp.moist[1])} ideal` };
  if (t.m > sp.moist[2] + 0.08) return { act: 'wait', text: `Wet (${pc(t.m)}): skip watering` + (state.tiles[i].d > 0.8 ? ' and ease its gate' : '') };
  if (t.weeds > 0.35) return { act: 'weed', text: 'Weeds are crowding it: pull them' };
  if (t.n < 0.3) return { act: 'compost', text: 'Soil is hungry: add compost' };
  return { act: null, text: 'Growing well: nothing needed today' };
}

// One sentence for the day, the most pressing first: frost, ripe crops, dry beds, an order running out of time, then something to sow.
export function headline(state, micro = null) {
  const plants = Object.entries(state.plants).map(([k, p]) => [Number(k), p]);
  const tmr = forecastFor(state.seed, state.day, 1);
  const tender = plants.filter(([k, p]) => SPECIES[p.sp].temp[0] > -1 && !micro?.[k]?.safe);
  if (tmr.frost && tender.length) return { kind: 'frost', text: `Frost tomorrow night (${tmr.nightMin.toFixed(0)}°C): pick or cover ${plural(tender.length, 'tender crop')}` };
  const ripe = plants.filter(([, p]) => p.p >= 1 && SPECIES[p.sp].kind !== 'tree');
  if (ripe.length) {
    const names = [...new Set(ripe.map(([, p]) => SPECIES[p.sp].name))].slice(0, 3).join(', ');
    return { kind: 'harvest', text: `${plural(ripe.length, 'crop')} ripe: harvest ${names}` };
  }
  const dry = plants.filter(([k, p]) => state.tiles[k].m < SPECIES[p.sp].moist[1] - 0.03);
  if (dry.length && tmr.rain <= 0.5) return { kind: 'water', text: `${plural(dry.length, 'bed')} below the ideal moisture and no rain tomorrow: water them` };
  const soon = openOrders(state).filter((o) => o.due - state.day <= 6 && harvestCount(state, o.item) < o.qty).sort((a, b) => a.due - b.due)[0];
  if (soon) {
    const have = harvestCount(state, soon.item), coming = Object.values(ripeIn(state)).filter((r) => r.sp === soon.item && r.inDays <= soon.due - state.day).length * SPECIES[soon.item].yield;
    return { kind: 'order', text: `${soon.who}: ${soon.qty} ${SPECIES[soon.item].name} by day ${soon.due}. Have ${have}, about ${coming} more ripen in time` };
  }
  if (dry.length) return { kind: 'rain', text: `${plural(dry.length, 'bed')} are dry but ${tmr.label.toLowerCase()} tomorrow will water them` };
  return { kind: 'calm', text: `Tomorrow: ${tmr.label.toLowerCase()}, ${Math.round(tmr.temp)}°C${tmr.estimate ? ' (estimate)' : ''}. Beds are in good shape` };
}

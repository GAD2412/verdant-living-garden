// Calendar advice: recommendations computed from the live state, the real weather rules and a cloned fast-forward.
// Nothing is hard-coded to look favourable: with no seeds or no open order the card says so. Beyond tomorrow the weather is an estimate.

import { SPECIES, fit4 } from '../sim/species.js';
import { weatherOf, forecastFor, YEAR_DAYS } from '../sim/weather.js';
import { openOrders, forecast } from '../sim/game.js';
import { harvestCount } from '../sim/garden.js';
import { plan } from '../sim/irrigation.js';

export function advice(s) {
  const firstFrost = [...Array(30).keys()].map((k) => forecastFor(s.seed, s.day, k + 1)).find((w) => (w.frost || w.nightMin < 1) && w.day > s.day && w.day <= YEAR_DAYS);
  const out = [], tomorrow = forecastFor(s.seed, s.day, 1), today = weatherOf(s.seed, s.day);
  const orders = openOrders(s);
  // 1. what to sow: seeds in stock that fit today's temperature and would ripen before the year ends
  const sow = Object.keys(s.seeds).filter((id) => s.seeds[id] > 0 && SPECIES[id].kind !== 'tree').map((id) => {
    const sp = SPECIES[id], fit = fit4(today.temp, sp.temp), ripeDay = s.day + Math.ceil(sp.grow / 0.8);
    const ord = orders.find((o) => o.item === id && ripeDay <= o.due);
    return { id, fit, ripeDay, ord };
  }).filter((x) => x.fit > 0.5 && x.ripeDay <= YEAR_DAYS && !(firstFrost && SPECIES[x.id].temp[0] > -1 && x.ripeDay > firstFrost.day)) // a tender crop that cannot ripen before the first frost is not worth sowing outdoors.sort((a, b) => (b.ord ? 1 : 0) - (a.ord ? 1 : 0) || b.fit - a.fit).slice(0, 3);
  out.push(sow.length
    ? { h: 'Sow today', t: sow.map((x) => `${SPECIES[x.id].name} (ripe about day ${x.ripeDay}${x.ord ? `, in time for ${x.ord.who}'s order` : ''}${firstFrost && SPECIES[x.id].temp[0] > -1 ? `; sow by day ${firstFrost.day - Math.ceil(SPECIES[x.id].grow / 0.8)} to beat the frost` : ''})`).join('; ') + '.' }
    : { h: 'Sow today', t: 'No seed in your pouch suits today\'s temperature. Check the Market.' });
  // 2. watering
  const wet = tomorrow.rain > 0.3;
  const p = plan(s), dry = Object.entries(s.plants).filter(([i, pl]) => s.tiles[i].m < SPECIES[pl.sp].moist[0] + 0.08).length;
  out.push({ h: 'Watering', t: wet ? `Rain is certain tomorrow (${tomorrow.label}): skip hand watering unless a bed is already wilting.` : dry ? `${dry} planted bed${dry > 1 ? 's are' : ' is'} dry and tomorrow is ${tomorrow.label.toLowerCase()}: water now.` : `Beds are fine today; tomorrow is ${tomorrow.label.toLowerCase()}. ${Math.round(p.drawn)} units flow from the reservoir overnight.` });
  // 3. frost: countdown to the first frost (an estimate beyond tomorrow) and what it would take
  if (firstFrost) {
    const left = firstFrost.day - s.day, tender = Object.values(s.plants).filter((pl) => SPECIES[pl.sp].temp[0] > -1).length;
    out.push({ h: 'Frost', t: `First frost ${firstFrost.estimate ? 'expected (estimate)' : 'tomorrow'} on day ${firstFrost.day}, in ${left} day${left > 1 ? 's' : ''}, night ${firstFrost.nightMin.toFixed(0)}°C. ${tender ? `${tender} tender plant${tender > 1 ? 's are' : ' is'} outdoors: harvest ripe ones, net or move them under glass before then.` : 'Nothing tender is outdoors.'}` });
  }
  // 4. orders and selling
  const f8 = forecast(s, 8);
  const lines = orders.slice(0, 3).map((o) => {
    const have = harvestCount(s, o.item), left = o.due - s.day;
    const comingSoon = Object.values(f8.ripe).filter((r) => r.sp === o.item && r.inDays <= left).length * SPECIES[o.item].yield;
    return have >= o.qty ? `${o.item}: ready to deliver (${have}/${o.qty})` : have + comingSoon >= o.qty ? `${o.item}: ${have}/${o.qty} now, more ripens before day ${o.due}` : `${o.item}: ${have}/${o.qty}, only about ${comingSoon} more expected before day ${o.due} (forecast, may slip)`;
  });
  out.push({ h: 'Orders', t: lines.length ? lines.join('. ') + '.' : 'No open orders: sell spare produce at the Market.' });
  return out;
}

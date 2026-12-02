// The permanent season strip: the 12 days of the current season, each with its weather and temperature, with today highlighted.
// Past days show what happened, tomorrow is exact (the sim rolls it), later days are estimates (dashed). Markers come from real rules:
// a snowflake where the night frosts, a coin where an order falls due, a star on the festival day.

import { SEASONS, SEASON_DAYS, seasonOf, dayInSeason, weatherOf, forecastFor } from '../sim/weather.js';
import { openOrders, shownDay, FESTIVAL_DAY } from '../sim/game.js';
import { SPECIES } from '../sim/species.js';
import { icon, weatherIcon } from './icons.js';

const frosty = (w) => w.frost || w.nightMin < 1;

export function seasonStrip(s) {
  const day = shownDay(s), season = seasonOf(day), first = season * SEASON_DAYS + 1;
  const due = new Map();
  for (const o of openOrders(s)) due.set(o.due, [...(due.get(o.due) ?? []), `${o.who}: ${o.qty} ${SPECIES[o.item].name}`]);
  const cells = Array.from({ length: SEASON_DAYS }, (_, k) => {
    const d = first + k, ahead = d - day;
    const w = ahead < 0 ? weatherOf(s.seed, d) : ahead === 0 ? weatherOf(s.seed, d) : forecastFor(s.seed, day, ahead);
    const cls = ahead < 0 ? 'past' : ahead === 0 ? 'today' : ahead === 1 ? 'next' : 'est';
    const marks = (frosty(w) ? '<u class="mk frost" title="Frost">❄</u>' : '') + (due.has(d) ? '<u class="mk order" title="Order due"></u>' : '') + (d === FESTIVAL_DAY ? '<u class="mk fest" title="Grand Bloom Festival">★</u>' : '');
    const tip = `Day ${dayInSeason(d)}: ${w.label}, ${Math.round(w.temp)}°C, night ${Math.round(w.nightMin)}°C${ahead > 1 ? ' (estimate)' : ''}${due.has(d) ? '. Due: ' + due.get(d).join('; ') : ''}`;
    return `<div class="sd ${cls}" title="${tip}"><b>${dayInSeason(d)}</b>${icon(weatherIcon(w), 26)}<span>${Math.round(w.temp)}°</span>${marks}</div>`;
  }).join('');
  const w0 = weatherOf(s.seed, day), tm = forecastFor(s.seed, day, 1);
  return `<div class="ss-head"><b class="season s${season}">${SEASONS[season]}</b><span>Day ${dayInSeason(day)}/${SEASON_DAYS}</span><span class="wx">${icon(weatherIcon(w0), 18)} ${w0.label} ${Math.round(w0.temp)}°C, night ${Math.round(w0.nightMin)}°</span><span class="wx tmr">Tomorrow ${tm.label.toLowerCase()} ${Math.round(tm.temp)}°C</span><em>${s.status === 'won' ? 'Festival day!' : `Grand Bloom in ${Math.max(0, FESTIVAL_DAY - s.day + 1)} days`}</em></div><div class="ss-days">${cells}</div>`;
}

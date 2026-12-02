// Garden Diary: the same bed across several real days. Snapshots come from sim/diary.js (recorded by the daily tick);
// the plant pictures are the game's own plant models drawn at the recorded growth progress.

import { SPECIES } from '../sim/species.js';
import { xyOf } from '../sim/layout.js';
import { bedHistory } from '../sim/diary.js';
import { meter } from './hud.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const CARE = { prepare: 'dug', plant: 'sown', water: 'watered', compost: 'composted', weed: 'weeded', mulch: 'mulched', net: 'netted', pest: 'de-pested', spray: 'sprayed', harvest: 'harvested' };

// Beds with the longest recorded plant history first: the diary opens on the bed with the most to show.
function beds(s) {
  const n = new Map();
  for (const e of s.diary ?? []) for (const [k, b] of Object.entries(e.beds)) if (b.sp) n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k]) => +k);
}

function mainCrop(s, k) {
  const t = {};
  for (const e of s.diary ?? []) { const b = e.beds[k]; if (b?.sp) t[b.sp] = (t[b.sp] ?? 0) + 1; }
  return Object.entries(t).sort((a, b) => b[1] - a[1])[0]?.[0];
}

export function diary(G, arg) {
  const s = G.state, list = beds(s);
  if (arg != null && !list.includes(arg) && bedHistory(s, arg).length) list.unshift(arg); // a bed asked for by name always gets a tab
  if (!list.length) return { title: 'Garden Diary', sub: 'Nothing recorded yet.', body: '<p class="muted">Plant something and end the day: the diary records each bed every evening.</p>' };
  const tile = list.includes(arg) ? arg : list[0];
  const all = bedHistory(s, tile), tally = {};
  for (const h of all) if (h.sp) tally[h.sp] = (tally[h.sp] ?? 0) + 1;
  const crop = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0]; // the crop that held this bed longest: the diary follows one plant's life
  const hist = all.filter((h) => h.sp === crop || (!h.sp && h.care.length && all.indexOf(h) > all.findIndex((q) => q.sp === crop)));
  // up to 6 snapshots: always the first and the latest, the rest evenly between
  const pick = hist.length <= 6 ? hist : Array.from({ length: 6 }, (_, k) => hist[Math.round((k * (hist.length - 1)) / 5)]);
  const [x, y] = xyOf(tile);
  const tabs = list.map((k, n) => `<button data-act="diaryBed|${k}" class="${k === tile ? 'on' : ''}">${(SPECIES[mainCrop(s, k)]?.name ?? 'Bed ' + (n + 1))}</button>`).join('');
  const cols = pick.map((h) => `<div class="card dcol"><h3>Day ${h.day}</h3>
    ${h.sp ? `<img class="big" style="height:150px;width:100%;object-fit:contain" alt="${esc(SPECIES[h.sp].name)}" src="${G.portraits.portrait(h.sp, h.p, 0)}"><p><b>${esc(SPECIES[h.sp].name)}</b><br><span class="small">${Math.round(h.p * 100)}% grown, health ${Math.round(h.h * 100)}%</span></p>` : '<p class="muted small">Bare bed</p>'}
    <div class="fits"><div><span>surface</span>${meter(h.m, 'water')}</div><div><span>deep</span>${meter(h.d, 'water')}</div></div>
    <p class="small">${esc(h.label)}, ${h.temp}°C${h.rain > 0.2 ? ', rain' : ''}</p>
    <p class="small">${h.care.length ? h.care.map((c) => `<span class="tag">${CARE[c] ?? c}</span>`).join(' ') : '<span class="muted">no care</span>'}</p></div>`).join('');
  return { title: 'Garden Diary', sub: `Bed at ${x},${y}: the same bed on ${pick.length} recorded days.`,
    body: `<nav class="sh-tabs">${tabs}</nav><div class="grid" style="grid-template-columns:repeat(${pick.length},minmax(0,1fr));gap:8px">${cols}</div>` };
}

export const diaryActions = { diaryBed: (G, [k], { open }) => { open('diary', +k); return false; } };

// Soil section of one bed, drawn from the real tile state: the surface layer and the deep layer filled to their moisture, the crop's
// comfortable band on the surface, the roots down to the depth this species reaches, the channel water arriving tonight and
// tomorrow's levels as yellow ticks. Every number and length comes from the simulation (tile.m, tile.d, ROOT, species.moist, plan()).

import { SPECIES, ROOT } from '../sim/species.js';
import { produce } from './itemIcons.js';

const W = 292, X0 = 34, X1 = 284, CX = 160;
const SURF = { y: 52, h: 50 }, DEEP = { y: 104, h: 78 };
const pc = (v) => Math.round((v ?? 0) * 100);

export function soilSection(tile, plant, tomorrow, delivered) {
  const sp = plant ? SPECIES[plant.sp] : null;
  const m = Math.min(1, tile.m), d = Math.min(1, tile.d ?? 0);
  const ySurf = (v) => SURF.y + SURF.h - Math.min(1, v) * SURF.h, yDeep = (v) => DEEP.y + DEEP.h - Math.min(1, v) * DEEP.h;
  // roots: the main root reaches ROOT x growth of the way down both layers; four side roots branch off it
  const reach = plant ? (ROOT[plant.sp] ?? 0.4) * (0.35 + 0.65 * Math.min(1, plant.p * 2)) : 0, depth = SURF.y + 6 + reach * (DEEP.y + DEEP.h - SURF.y - 14);
  const roots = plant ? `<path d="M${CX} ${SURF.y} C${CX - 6} ${(SURF.y + depth) / 2} ${CX + 6} ${(SURF.y + depth) / 2} ${CX} ${depth}" class="rt"/>` + [0.3, 0.5, 0.7, 0.9].map((f, k) => { const y = SURF.y + (depth - SURF.y) * f, s = k % 2 ? 1 : -1, len = 26 * (1.1 - f * 0.5); return `<path d="M${CX} ${y} q${s * len * 0.5} ${len * 0.1} ${s * len} ${len * 0.45}" class="rt thin"/>`; }).join('') : '';
  const band = sp ? `<line x1="${X0}" x2="${X1}" y1="${ySurf(sp.moist[1])}" y2="${ySurf(sp.moist[1])}" class="band"/><line x1="${X0}" x2="${X1}" y1="${ySurf(sp.moist[2])}" y2="${ySurf(sp.moist[2])}" class="band"/><text x="${X1 - 2}" y="${ySurf(sp.moist[2]) - 3}" class="lbl r">ideal ${pc(sp.moist[1])}-${pc(sp.moist[2])}%</text>` : '';
  const tm = tomorrow ? `<path d="M${X0 - 8} ${ySurf(tomorrow.m)} l9 -5 v10z" class="tm"/><path d="M${X0 - 8} ${yDeep(tomorrow.d ?? 0)} l9 -5 v10z" class="tm"/>` : '';
  const dd = tomorrow ? pc(tomorrow.d) - pc(d) : 0;
  const soak = tomorrow ? `<text x="${X1 - 2}" y="${DEEP.y - 3}" class="lbl r">${dd === 0 ? '' : (dd > 0 ? `soaks down ${dd}%` : `wicks up ${-dd}%`)}</text>` : '';
  const flow = delivered > 0.05 ? `<path d="M2 ${SURF.y + 22} h22 l-6 -6 m6 6 l-6 6" class="flow"/><text x="3" y="${SURF.y + 14}" class="lbl">+${delivered.toFixed(1)}</text>` : '';
  return `<svg class="section" viewBox="0 0 ${W} ${DEEP.y + DEEP.h + 14}" role="img" aria-label="Soil section">
    ${plant ? `<image href="${produce(plant.sp)}" x="${CX - 24}" y="2" width="48" height="48"/>` : '<text x="130" y="36" class="lbl">empty bed</text>'}
    <rect x="${X0}" y="${SURF.y}" width="${X1 - X0}" height="${SURF.h}" class="soil s"/><rect x="${X0}" y="${ySurf(m)}" width="${X1 - X0}" height="${m * SURF.h}" class="wet"/>
    <rect x="${X0}" y="${DEEP.y}" width="${X1 - X0}" height="${DEEP.h}" class="soil d"/><rect x="${X0}" y="${yDeep(d)}" width="${X1 - X0}" height="${d * DEEP.h}" class="wet"/>
    ${band}${roots}${tm}${flow}${soak}
    <text x="${X0 + 6}" y="${SURF.y + 15}" class="lbl">Surface ${pc(m)}%${tomorrow ? ' → ' + pc(tomorrow.m) + '%' : ''}</text>
    <text x="${X0 + 6}" y="${DEEP.y + 15}" class="lbl">Deep ${pc(d)}%${tomorrow ? ' → ' + pc(tomorrow.d) + '%' : ''}</text>
    ${plant ? `<text x="${X0 + 6}" y="${DEEP.y + DEEP.h - 6}" class="lbl">${reach > 0.55 ? 'roots drink from the deep layer' : reach > 0.3 ? 'roots reach into the deep layer' : 'shallow roots: surface water only'}</text>` : ''}
  </svg>`;
}

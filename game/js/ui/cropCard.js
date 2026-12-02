// The selected-crop card: everything the player needs to decide about one planted bed, from the live state. Name and stage, days to ripe
// (cloned fast-forward), surface moisture now and tomorrow against the crop's ideal band, its worst growing condition, the next sensible
// action and any open order for it. In the water overlay the card shows the soil section instead of the bars.

import { SPECIES, stageOf, ROOT } from '../sim/species.js';
import { CAUSE_TEXT, conditions } from '../sim/growth.js';
import { openOrders } from '../sim/game.js';
import { harvestCount } from '../sim/garden.js';
import { nextAction, ripeIn } from '../sim/advice.js';
import { produce } from './itemIcons.js';
import { soilSection } from './soilSection.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pc = (v) => Math.round((v ?? 0) * 100);

// moisture bar with the crop's ideal band shaded, a marker for now and a ring for tomorrow
function moistBar(sp, now, tmr) {
  const lo = pc(sp.moist[1]), hi = pc(sp.moist[2]);
  return `<div class="mbar"><i class="band" style="left:${lo}%;width:${hi - lo}%"></i><i class="now" style="left:${Math.min(100, pc(now))}%"></i>${tmr != null ? `<i class="tmr" style="left:${Math.min(100, pc(tmr))}%"></i>` : ''}</div>`;
}

export function cropCard({ s, i, micro, weather, tomorrow, delivered, overlay }) {
  const pl = s.plants[i], t = s.tiles[i];
  if (!pl) return '';
  const sp = SPECIES[pl.sp], st = stageOf(sp, pl.p), c = conditions(s, micro, weather, i);
  const worst = Object.entries(c.fits).sort((a, b) => a[1] - b[1])[0];
  const eta = pl.p >= 1 ? 'Ripe now' : ripeIn(s)[i] ? `Ripe in about ${ripeIn(s)[i].inDays} day${ripeIn(s)[i].inDays > 1 ? 's' : ''}` : sp.regrow != null || sp.kind === 'tree' ? 'Not ripe within 16 days' : 'Needs more than 16 days at this pace';
  const next = nextAction(s, i, micro);
  const order = openOrders(s).find((o) => o.item === pl.sp);
  const tm = tomorrow?.[i];
  const body = overlay
    ? soilSection(t, pl, tm, delivered)
    : `<div class="mrow"><span>Moisture ${pc(t.m)}%${tm ? ` → ${pc(tm.m)}% tomorrow` : ''}</span><em>ideal ${pc(sp.moist[1])}-${pc(sp.moist[2])}%</em></div>${moistBar(sp, t.m, tm?.m)}`;
  return `<h4><img alt="" src="${produce(pl.sp)}">${esc(sp.name)}<small>${esc(st.name)}</small></h4>
    <p class="eta ${pl.p >= 1 ? 'ripe' : ''}">${eta}</p>${body}
    ${worst[1] < 0.7 ? `<p class="warn">${esc(CAUSE_TEXT[worst[0]](c, sp))}${pl.pests > 0.2 ? '. Pests are feeding on it' : ''}</p>` : pl.pests > 0.2 ? '<p class="warn">Pests are feeding on it</p>' : ''}
    <p class="next ${next?.act ? 'do' : ''}">${next?.act ? '▶ ' : ''}${esc(next?.text ?? '')}</p>
    ${order ? `<p class="small ord">${esc(order.who)} wants ${order.qty} by day ${order.due} (basket ${harvestCount(s, order.item)})</p>` : ''}
    <p class="small roots">${(ROOT[pl.sp] ?? 0.4) >= 0.7 ? 'Deep roots' : (ROOT[pl.sp] ?? 0.4) <= 0.3 ? 'Shallow roots' : 'Medium roots'}</p>`;
}

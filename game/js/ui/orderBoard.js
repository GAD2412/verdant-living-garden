// The persistent order board: the next three open orders with the produce icon, progress from the basket and days left.
// Progress is the real basket count, so it moves the moment something is picked.

import { openOrders } from '../sim/game.js';
import { SPECIES } from '../sim/species.js';
import { harvestCount } from '../sim/garden.js';
import { produce } from './itemIcons.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function orderBoard(s) {
  const orders = openOrders(s).sort((a, b) => a.due - b.due).slice(0, 3);
  if (!orders.length) return '<h3>Orders</h3><p class="muted small">No open orders. Sell spare produce at the Market.</p>';
  const rows = orders.map((o) => {
    const have = Math.min(harvestCount(s, o.item), o.qty), left = o.due - s.day;
    return `<div class="ob ${left <= 2 ? 'late' : ''} ${have >= o.qty ? 'ready' : ''}" title="${esc(o.who)} pays ${o.coin} coins"><img alt="" src="${produce(o.item)}"><div><b>${esc(SPECIES[o.item].name)} <i>${have}/${o.qty}</i></b><span class="meter"><i style="width:${Math.round((have / o.qty) * 100)}%"></i></span></div><em>${left <= 0 ? 'today' : left + 'd'}</em></div>`;
  }).join('');
  return `<h3>Orders</h3>${rows}`;
}

// Market, Orders and Upgrades sheets. Every button maps to one sim action; prices shown are the ones the sim charges.

import { seedPacket } from './itemIcons.js';
import { SPECIES, SHOP_SEEDS } from '../sim/species.js';
import { SHOP } from '../sim/actions.js';
import * as A from '../sim/actions.js';
import { deliver, canDeliver } from '../sim/orders.js';
import { UPGRADES, buyUpgrade, openOrders } from '../sim/game.js';
import { harvestCount, harvestQuality } from '../sim/garden.js';
import { SEASONS, seasonOf } from '../sim/weather.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pct = (v) => Math.round(v * 100) + '%';

export function market(G) {
  const s = G.state, now = SEASONS[seasonOf(s.day)];
  const seeds = SHOP_SEEDS.map((id) => {
    const sp = SPECIES[id], cost = sp.seed * 3;
    return `<div class="card"><img src="${seedPacket(id)}" alt="" width="64" height="64" style="float:left;margin-right:8px"><b>${esc(sp.name)}</b><div class="small muted">${esc(sp.season)}</div><div class="small">Have ${s.seeds[id] ?? 0} · sells ${sp.price}</div><button class="btn" data-act="buyseed|${id}" ${s.money < cost ? 'disabled' : ''}>3 seeds · ${cost}</button></div>`;
  }).join('');
  const supplies = [['compost', 'Compost', 'Restores bed nutrients.'], ['mulch', 'Mulch', 'Cuts evaporation and weeds.'], ['net', 'Netting', 'Blocks pests, dims light 6%.'], ['soap', 'Soap spray', 'Cures aphids on a bed.']]
    .map(([k, n, t]) => `<div class="card"><b>${n}</b> <span class="muted small">have ${s.supplies[k] ?? 0}</span><div class="small muted">${t}</div><button class="btn" data-act="buysupply|${k}" ${s.money < SHOP[k].cost ? 'disabled' : ''}>1 · ${SHOP[k].cost}</button></div>`).join('');
  const crops = Object.keys(s.harvest).filter((id) => harvestCount(s, id) > 0);
  const sell = crops.length ? crops.map((id) => {
    const sp = SPECIES[id], n = harvestCount(s, id), each = Math.round(sp.price * (0.6 + 0.8 * harvestQuality(s, id)));
    return `<tr><td>${esc(sp.name)}</td><td>${n}</td><td>${pct(harvestQuality(s, id))}</td><td>${each} each</td><td><button class="btn alt" data-act="sell|${id}|1">Sell 1</button> <button class="btn alt" data-act="sell|${id}|${n}">Sell all</button></td></tr>`;
  }).join('') : '<tr><td class="muted">Your basket is empty.</td></tr>';
  return { title: 'Market', sub: `${now} stall · ${s.money} coin`, body: `<div class="grid g2" style="grid-template-columns:1.6fr 1fr"><div><h3>Seeds</h3><div class="grid g3">${seeds}</div></div><div><h3>Supplies</h3><div class="grid g2">${supplies}</div><h3 style="margin-top:12px">Sell harvest</h3><table class="t"><tr><th>Crop</th><th>Qty</th><th>Quality</th><th>Price</th><th></th></tr>${sell}</table></div></div>` };
}

export function orders(G) {
  const s = G.state;
  const open = openOrders(s).map((o) => {
    const sp = SPECIES[o.item], ok = canDeliver(s, o), left = o.due - s.day;
    return `<div class="card"><h3>${esc(o.who)} <span class="tag ${left <= 2 ? 'bad' : 'warn'}">${left < 0 ? 'late' : left + ' day' + (left === 1 ? '' : 's') + ' left'}</span></h3><p>${o.qty} × ${esc(sp.name)}, quality ≥ ${pct(o.minQ)}</p><p class="small muted">Basket: ${harvestCount(s, o.item)}/${o.qty}, quality ${pct(harvestQuality(s, o.item))}</p><p>Pays <b class="price">${o.coin} coin</b> · +${o.rep} reputation${o.bonus ? ' · ' + o.bonus[1] + ' ' + esc(SPECIES[o.bonus[0]].name) + ' seed' : ''}</p><button class="btn" data-act="deliver|${o.id}" ${ok ? '' : 'disabled'}>Deliver</button></div>`;
  }).join('') || '<p class="muted">No open orders. New ones arrive as the seasons turn.</p>';
  const done = s.orders.filter((o) => o.done).length, failed = s.orders.filter((o) => o.failed).length;
  return { title: 'Orders', sub: `${done} delivered · ${failed} missed · reputation ${s.rep}`, body: `<div class="grid g3">${open}</div>` };
}

export function upgrades(G) {
  const s = G.state;
  const cards = Object.entries(UPGRADES).map(([id, u]) => `<div class="card"><h3>${esc(u.name)}</h3><p>${esc(u.text)}</p>${s.upgrades[id] ? '<span class="tag good">Owned</span>' : `<button class="btn" data-act="upgrade|${id}" ${s.money < u.cost ? 'disabled' : ''}>Buy · ${u.cost}</button>`}</div>`).join('');
  return { title: 'Upgrades', sub: `${s.money} coin`, body: `<div class="grid g2">${cards}</div>` };
}

const say = (G, r, ok, bad) => G.ui.toast(r.ok ? ok : (r.reason ?? bad), r.ok ? 'good' : 'warn');

export const shopActions = {
  buyseed: (G, [id]) => { const r = A.buySeeds(G.state, id); say(G, r, `Bought 3 ${SPECIES[id].name} seeds`, 'Cannot buy'); },
  buysupply: (G, [k]) => { const r = A.buySupply(G.state, k); say(G, r, `Bought ${k}`, 'Cannot buy'); },
  sell: (G, [id, n]) => { const r = A.sell(G.state, id, +n); say(G, r, `Sold ${n} ${SPECIES[id].name}`, 'Nothing to sell'); },
  deliver: (G, [id]) => { const r = deliver(G.state, id); say(G, r, 'Order delivered', 'Cannot deliver'); },
  upgrade: (G, [id]) => { const r = buyUpgrade(G.state, id); say(G, r, `${UPGRADES[id].name} installed`, 'Cannot buy'); },
};

// The journal: one full-page sheet at a time (calendar, herbarium, market, orders, upgrades, day report, festival).
// This file is only the shell: it frames the page, draws the tabs and routes data-act clicks to the sheet modules.

import { icon } from './icons.js';
import { calendar } from './sheetCalendar.js';
import { herbarium, herbariumActions } from './sheetHerbarium.js';
import { market, orders, upgrades, shopActions } from './sheetMarket.js';
import { day, festival, reportActions } from './sheetReports.js';
import { diary, diaryActions } from './sheetDiary.js';

const VIEWS = { diary, calendar, herbarium, market, orders, upgrades, day, festival };
const ACTIONS = { ...diaryActions, ...herbariumActions, ...shopActions, ...reportActions };
const TABS = [['calendar', 'Calendar'], ['herbarium', 'Herbarium'], ['diary', 'Diary'], ['market', 'Market'], ['orders', 'Orders'], ['upgrades', 'Upgrades']];

export function createSheets(G) {
  const el = document.getElementById('sheet');
  let cur = null;

  function render() {
    const v = VIEWS[cur.name](G, cur.arg);
    const tabs = TABS.some(([id]) => id === cur.name)
      ? `<nav class="sh-tabs">${TABS.map(([id, label]) => `<button data-act="tab|${id}" class="${id === cur.name ? 'on' : ''}">${label}</button>`).join('')}</nav>` : '';
    el.innerHTML = `<header class="sh-head"><h2>${v.title}</h2><span class="sub">${v.sub ?? ''}</span><button class="x" data-act="close" aria-label="Close">${icon('close', 18)}</button></header>${tabs}<div class="sh-body">${v.body}</div>`;
    el.hidden = false; el.classList.toggle('side', cur.name === 'festival'); // the festival leaves the garden in view
  }
  const open = (name, arg) => { cur = { name, arg }; render(); };
  const close = () => { cur = null; el.hidden = true; el.innerHTML = ''; G.ui.refresh(); };

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const [name, ...args] = b.dataset.act.split('|');
    if (name === 'close') return close();
    if (name === 'tab') return open(args[0]);
    const act = ACTIONS[name];
    if (!act) return;
    const keep = act(G, args, { open, close });
    G.changed(); G.ui.refresh();
    if (keep !== false && cur) render();
  });

  return { open, close, isOpen: () => !!cur, el };
}

// Full-page journal sheets (calendar, herbarium, market, orders, upgrades, day report, festival). Filled in by later milestones.

export function createSheets(G) {
  const el = document.getElementById('sheet');
  let open = null;
  const close = () => { open = null; el.hidden = true; el.innerHTML = ''; };
  return { open: (name) => { void name; }, close, isOpen: () => !!open, el };
}

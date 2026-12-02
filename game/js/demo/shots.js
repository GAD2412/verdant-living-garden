// Screenshot scenes: played through the real game rules, then rendered by the real renderer. Filled in at the screenshot milestone.

export function installShots(G) {
  if (!G.params.get('shot')) return;
  window.__shotReady = false;
}

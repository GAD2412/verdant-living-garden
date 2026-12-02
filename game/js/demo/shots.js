// Screenshot scenes. ?shot=<name>&seed=7 replays the real autoplay gardener through the real rules up to a day,
// stages the camera and gardener, and the real renderer draws it. Nothing here edits state to look better.
// A scene with `act` performs a real gardening task through the controller and freezes mid-motion.

import { playDay } from './autoplay.js';
import { newGame } from '../sim/game.js';
import { xyOf, GATES, idx } from '../sim/layout.js';
import { SPECIES, ROOT, isBlooming } from '../sim/species.js';
import { setTool } from '../view/gardener.js';
import { walkable, inReach } from '../walk.js';

const SCENES = {
  garden: { day: 30, zoom: 2.2, crop: 'dense', shift: [-1.2, 0.5], tool: 'water', act: 'water' },
  bloom: { day: 30, zoom: 3.4, crop: 'dense', tool: 'harvest' },
  diary: { day: 33, zoom: 2.4, crop: 'dense', tool: 'hand', sheet: 'diary', bed: ['tomato', 'pumpkin', 'strawberry', 'sunflower'] },
  planner: { day: 20, zoom: 1.75, at: [14, 9.6], tool: 'hand', overlay: true, gate: 'c', focusNear: 'c' },
  festival: { day: 49, zoom: 2.3, at: [25.6, 20.4], tool: 'hand', sheet: 'festival' },
};

// the most developed plant of a species: the natural focus of a scene
const bestOf = (s, sp) => Object.entries(s.plants).filter(([, p]) => p.sp === sp).sort((a, b) => b[1].p - a[1].p)[0]?.[0];
const fullBloom = (s, sp) => Object.values(s.plants).some((p) => p.sp === sp && p.p >= 0.85 && p.health > 0.7 && isBlooming(SPECIES[sp], p.p));
// the bed with the most colour nearby: distinct species in flower or carrying ripe fruit, then plain plant count
const showy = (p) => (SPECIES[p.sp].bloom ? isBlooming(SPECIES[p.sp], p.p) : p.p >= 0.75) && p.health > 0.5 && p.sp !== 'fern';
function densest(s, southOpen = false) {
  const all = Object.keys(s.plants).map((i) => [i, ...xyOf(+i)]);
  const at = all;
  // a low crop (strawberry, lettuce...) with open path on its far side: the gardener stands there facing the camera, visible over it
  const LOW = new Set(['strawberry', 'lettuce', 'carrot', 'radish', 'cabbage', 'tulip', 'fern']);
  const clear = (x, y) => [-1, 0, 1].every((dx) => [0, 1].every((dy) => { const p = s.plants[idx(x + dx, y + dy)]; return !p || LOW.has(p.sp); })); // nothing tall between the camera and the gardener
  const cand = southOpen ? all.filter(([i, x, y]) => x >= 4 && x <= 24 && y >= 7 && y <= 19 && walkable(idx(x + 1, y)) && !s.plants[idx(x + 1, y)] && inReach(idx(x + 1, y), idx(x, y))) : all; // the gardener stands beside the bed on an empty tile, in three-quarter view
  const near = ([, x, y]) => at.filter(([, a, b]) => Math.abs(a - x) <= 3 && Math.abs(b - y) <= 3).map((q) => s.plants[q[0]]);
  const score = (q) => { const n = near(q); return new Set(n.filter(showy).map((p) => p.sp)).size * 4 + n.length * 0.3; };
  return cand.map((q) => [q[0], score(q)]).sort((a, b) => b[1] - a[1])[0]?.[0];
}

export function installShots(G, { derive, sheets, hud, control }) {
  const scene = SCENES[G.params.get('shot')];
  if (!scene) return;
  window.__shotReady = false;
  const s = newGame(Number(G.params.get('seed')) || 7);
  while (scene.until ? !scene.until(s) && s.day < 47 : s.day < scene.day) playDay(s);
  s.energy = 64;
  G.state = s;
  derive();

  const target = scene.crop === 'dense' ? densest(s, !!scene.act) : scene.crop ? bestOf(s, scene.crop) : null;
  if (scene.at) { G.gp.x = scene.at[0] - 0.5; G.gp.z = scene.at[1] - 2.2; G.stage.follow.set(scene.at[0], 0, scene.at[1]); }
  if (target != null) {
    const [x, y] = xyOf(+target);
    // a watering gardener stands beside the bed (east first), on an empty walkable tile in reach
    const front = scene.act ? [[1, 0], [-1, 0], [1, -1], [-1, -1], [0, -1], [0, 1]].map(([dx, dy]) => [x + dx, y + dy]).find(([a, b]) => walkable(idx(a, b)) && inReach(idx(a, b), +target)) : null;
    G.gp.x = (front ? front[0] : x + 1.5) + 0.5; G.gp.z = (front ? front[1] : y - 0.4) + 0.5; G.stage.follow.set(G.gp.x, 3, G.gp.z);
  }
  if (scene.shift) G.camShift = scene.shift;
  G.tool = scene.tool; setTool(G.gardener, scene.tool);
  if (scene.focusNear) {
    // the crop the soil section describes: the deepest-rooted plant (then the most grown) within five tiles of the gate under discussion
    const g = GATES.find((q) => q.id === scene.focusNear);
    const near = Object.keys(s.plants).map(Number).filter((i) => { const [x, y] = xyOf(i); return Math.abs(x - g.x) <= 5 && Math.abs(y - g.y) <= 5; });
    G.focus = near.sort((a, b) => (ROOT[s.plants[b].sp] ?? 0) - (ROOT[s.plants[a].sp] ?? 0) || s.plants[b].p - s.plants[a].p)[0];
  }
  if (scene.overlay) G.ui.toggleOverlay();
  G.stage.zoomGoal = G.stage.zoom = scene.zoom;
  if (scene.gate) { const g = GATES.find((q) => q.id === scene.gate); control.setHover(idx(g.x, g.y)); } // the controller derives the real preview
  if (scene.sheet) {
    // the diary opens on the bed of the wanted crop that has the longest recorded history
    let arg;
    if (scene.bed) {
      const run = {}; // bed -> days a wanted crop stood in it
      for (const e of s.diary) for (const [k, b] of Object.entries(e.beds)) if (scene.bed.includes(b.sp)) run[k] = (run[k] ?? 0) + 1;
      arg = Number(Object.entries(run).sort((a, b) => b[1] - a[1])[0]?.[0]);
    }
    sheets.open(scene.sheet, arg);
  }
  hud.render();

  if (scene.act && target != null) {
    // a real task: walk, pour, and freeze once the water is in the air
    setTimeout(() => control.order(+target, scene.act), 800);
    const t = setInterval(() => {
      const d = G.gardener.userData;
      if (d.clip === scene.act && d.clipT > 0.55 && document.querySelector('.floaty')) { clearInterval(t); setTimeout(() => { G.frozen = true; window.__shotReady = true; }, 250); } // wait until the real result label is up
    }, 30);
  } else setTimeout(() => { window.__shotReady = true; }, 2500); // let camera, wind and water settle
}

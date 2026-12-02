// Screenshot scenes. ?shot=<name>&seed=7 replays the real autoplay gardener through the real rules up to a day,
// stages the camera and gardener, and the real renderer draws it. Nothing here edits state to look better.
// A scene with `act` performs a real gardening task through the controller and freezes mid-motion.

import { playDay } from './autoplay.js';
import { newGame } from '../sim/game.js';
import { xyOf, GATES, idx } from '../sim/layout.js';
import { SPECIES, isBlooming } from '../sim/species.js';
import { setTool } from '../view/gardener.js';

const SCENES = {
  garden: { day: 30, zoom: 2.2, crop: 'dense', shift: [-1.6, 0.9], tool: 'water', act: 'water' },
  bloom: { day: 30, zoom: 3.4, crop: 'dense', tool: 'harvest' },
  diary: { day: 33, zoom: 2.4, crop: 'dense', tool: 'hand', sheet: 'diary', bed: ['tomato', 'pumpkin', 'strawberry', 'sunflower'] },
  planner: { day: 20, zoom: 2.4, crop: 'dense', tool: 'hand', overlay: true, gate: 'c' },
  festival: { day: 49, zoom: 1.85, at: [27.2, 20.2], tool: 'hand', sheet: 'festival' },
};

// the most developed plant of a species: the natural focus of a scene
const bestOf = (s, sp) => Object.entries(s.plants).filter(([, p]) => p.sp === sp).sort((a, b) => b[1].p - a[1].p)[0]?.[0];
const fullBloom = (s, sp) => Object.values(s.plants).some((p) => p.sp === sp && p.p >= 0.85 && p.health > 0.7 && isBlooming(SPECIES[sp], p.p));
// the bed with the most colour nearby: distinct species in flower or carrying ripe fruit, then plain plant count
const showy = (p) => (SPECIES[p.sp].bloom ? isBlooming(SPECIES[p.sp], p.p) : p.p >= 0.75) && p.health > 0.5 && p.sp !== 'fern';
function densest(s) {
  const at = Object.keys(s.plants).map((i) => [i, ...xyOf(+i)]);
  const near = ([, x, y]) => at.filter(([, a, b]) => Math.abs(a - x) <= 3 && Math.abs(b - y) <= 3).map((q) => s.plants[q[0]]);
  const score = (q) => { const n = near(q); return new Set(n.filter(showy).map((p) => p.sp)).size * 4 + n.length * 0.3; };
  return at.map((q) => [q[0], score(q)]).sort((a, b) => b[1] - a[1])[0]?.[0];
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

  const target = scene.crop === 'dense' ? densest(s) : scene.crop ? bestOf(s, scene.crop) : null;
  if (scene.at) { G.gp.x = scene.at[0] - 0.5; G.gp.z = scene.at[1] - 2.2; G.stage.follow.set(scene.at[0], 0, scene.at[1]); }
  if (target != null) { const [x, y] = xyOf(+target); const side = scene.act ? 1.2 : 1.5; G.gp.x = x + side; G.gp.z = y + (scene.act ? 0.5 : -0.4); G.stage.follow.set(G.gp.x, 3, G.gp.z); }
  if (scene.shift) G.camShift = scene.shift;
  G.tool = scene.tool; setTool(G.gardener, scene.tool);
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

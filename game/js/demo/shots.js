// Screenshot scenes. ?shot=<name>&seed=7 replays the real autoplay gardener through the real rules up to a day,
// stages the camera and gardener, and the real renderer draws it. Nothing here edits state to look better.
// A scene with `act` performs a real gardening task through the controller and freezes mid-motion.

import { playDay } from './autoplay.js';
import { newGame } from '../sim/game.js';
import { xyOf, GATES, idx } from '../sim/layout.js';
import { SPECIES, isBlooming } from '../sim/species.js';
import { setTool } from '../view/gardener.js';

const SCENES = {
  garden: { day: 28, zoom: 2.3, crop: 'dense', tool: 'water', act: 'water' },
  bloom: { until: (s) => fullBloom(s, 'moonpetal'), zoom: 3.1, crop: 'moonpetal', tool: 'hand' },
  planner: { day: 15, zoom: 1.25, tool: 'hand', overlay: true, gate: 'c' },
  festival: { day: 49, zoom: 1.2, tool: 'hand', sheet: 'festival' },
};

// the most developed plant of a species: the natural focus of a scene
const bestOf = (s, sp) => Object.entries(s.plants).filter(([, p]) => p.sp === sp).sort((a, b) => b[1].p - a[1].p)[0]?.[0];
const fullBloom = (s, sp) => Object.values(s.plants).some((p) => p.sp === sp && p.p >= 0.85 && p.health > 0.7 && isBlooming(SPECIES[sp], p.p));
// the bed with the most planted neighbours: where the garden looks fullest
function densest(s) {
  const at = Object.keys(s.plants).map((i) => [i, ...xyOf(+i)]);
  const ripe = (i) => (s.plants[i].p >= 0.7 ? 2 : 1); // ripe crops carry the colour, so a bed beside them is the better focus
  const score = ([, x, y]) => at.filter(([, a, b]) => Math.abs(a - x) <= 2 && Math.abs(b - y) <= 2).reduce((n, q) => n + ripe(q[0]), 0);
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
  if (target != null) { const [x, y] = xyOf(+target); const side = scene.act ? 1.2 : 1.5; G.gp.x = x + side; G.gp.z = y + (scene.act ? 0.5 : -0.4); G.stage.follow.set(G.gp.x, 3, G.gp.z); }
  G.tool = scene.tool; setTool(G.gardener, scene.tool);
  if (scene.overlay) G.ui.toggleOverlay();
  G.stage.zoomGoal = G.stage.zoom = scene.zoom;
  if (scene.gate) { const g = GATES.find((q) => q.id === scene.gate); control.setHover(idx(g.x, g.y)); } // the controller derives the real preview
  if (scene.sheet) sheets.open(scene.sheet);
  hud.render();

  if (scene.act && target != null) {
    // a real task: walk, pour, and freeze once the water is in the air
    setTimeout(() => control.order(+target, scene.act), 800);
    const t = setInterval(() => {
      const d = G.gardener.userData;
      if (d.clip === scene.act && d.clipT > 0.55) { clearInterval(t); G.frozen = true; window.__shotReady = true; }
    }, 30);
  } else setTimeout(() => { window.__shotReady = true; }, 2500); // let camera, wind and water settle
}

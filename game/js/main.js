// Boot and frame loop: builds the world, mirrors the authoritative garden state into the scene every frame,
// and wires the controller, HUD and journal sheets together. All game rules live in sim/; all drawing lives in view/.

import * as THREE from 'three';
// order matters for the source outline: rules first, then the player-facing logic and interface, then the drawing code
import { advanceDay, newGame, shownDay, FESTIVAL_DAY } from './sim/game.js';
import { computeMicro } from './sim/microclimate.js';
import { weatherOf, seasonOf, SEASONS } from './sim/weather.js';
import { SPECIES_IDS } from './sim/species.js';
import { idx, heightOf } from './sim/layout.js';
import { createController } from './controller.js';
import { createHelper } from './helper.js';
import { createHud } from './ui/hud.js';
import { createSheets } from './ui/sheets.js';
import { audio } from './audio.js';
import { buildStage } from './view/stage.js';
import { buildWorld } from './view/world.js';
import { buildPlantView } from './view/plantView.js';
import { buildFauna } from './view/fauna.js';
import { buildParticles } from './view/particles.js';
import { buildGardener, animateGardener, setTool } from './view/gardener.js';
import { createPortraits } from './view/portraits.js';
import { syncFlow, animateGates } from './view/flow.js';
import { uniforms } from './view/materials.js';
import { buildFestival } from './view/festival.js';
import { buildFlowArrows } from './view/flowArrows.js';
import { installShots } from './demo/shots.js';

const params = new URLSearchParams(location.search);
const G = { state: newGame(Number(params.get('seed')) || 7), tool: 'prepare', seed: null, hover: null, hoverGate: null, overlay: false, time: 0, gp: { x: 7.5, z: 3.5, speed: 0 }, params };

const stage = buildStage(document.getElementById('stage'));
const world = buildWorld(stage.scene);
Object.assign(G, { stage, world, plants: buildPlantView(world), fauna: buildFauna(stage.scene), parts: buildParticles(stage.scene), gardener: buildGardener() });
stage.scene.add(G.gardener);
G.gardener.scale.setScalar(2.1);
G.gardener.position.set(G.gp.x, heightOf(3), G.gp.z);
stage.zoomGoal = stage.zoom = 2.1;
setTool(G.gardener, G.tool);
G.portraits = createPortraits(stage.renderer);

function derive() {
  const s = G.state;
  G.weather = weatherOf(s.seed, shownDay(s));
  G.micro = computeMicro(s);
  G.irrigation = syncFlow(world, s);
  const season = seasonOf(shownDay(s));
  if (world.season !== season || !world.look) { world.applySeason(season); stage.setLook(world.look); }
  const w = G.weather;
  G.parts.weather.rain = w.rain > 0.5 ? Math.min(1, w.rain) : 0;
  G.parts.weather.snow = season === 3 || w.temp < 1 ? (w.rain > 0.3 ? 1 : 0.35) : 0;
  G.parts.weather.leaf = season === 2 ? 0.5 : 0;
  uniforms.uWind.value = 0.25 + w.wind * 0.9; uniforms.uSeason.value = season;
  audio.mood({ rain: G.parts.weather.rain, wind: w.wind, season });
}

G.changed = () => { G.dirty = true; };
G.ui = {
  toast: (t, k) => hud.toast(t, k), tip: () => hud.tip(), refresh: () => { hud.render(); },
  fly: (at, id) => hud.fly(at, id), floatText: (at, text, kind) => hud.floatText(at, text, kind),
  openSheet: (name, arg) => sheets.open(name, arg), closeSheet: () => sheets.close(), sheetOpen: () => sheets.isOpen(),
  toggleOverlay() { G.overlay = !G.overlay; G.plants.overlay = G.overlay; hud.render(); },
  cycleSeed(dir) {
    const have = SPECIES_IDS.filter((id) => (G.state.seeds[id] ?? 0) > 0); if (!have.length) return;
    G.seed = have[(have.indexOf(G.seed) + dir + have.length) % have.length]; hud.render(); control.setHover(G.hover?.tile ?? null);
  },
  endDay() {
    if (control.busy()) { hud.toast('Finish the current task first', 'warn'); return; }
    const before = seasonOf(G.state.day), s = G.state;
    const report = advanceDay(s);
    for (const r of report.ripened) G.plants.flash.set(r.tile, 1);
    audio.coin();
    G.changed(); derive();
    if (report.newSeason) { hud.banner(report.newSeason, `Day 1 of ${FESTIVAL_DAY / 4}. The garden changes with the season.`); audio.fanfare(); }
    if (s.status === 'won') sheets.open('festival'); else sheets.open('day', report);
    void before;
  },
};
const hud = createHud(G);
const sheets = createSheets(G);
const control = createController(G);
G.control = control;
control.attach();

hud.els.tools.addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) control.selectTool(b.dataset.tool); });
hud.els.seeds.addEventListener('click', (e) => { const b = e.target.closest('[data-seed]'); if (b) { G.seed = b.dataset.seed; if (G.tool !== 'plant') control.selectTool('plant'); hud.render(); control.setHover(G.hover?.tile ?? null); } });
hud.els.menu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-menu]'); if (!b) return; const m = b.dataset.menu;
  if (m === 'overlay') G.ui.toggleOverlay(); else if (m === 'endday') G.ui.endDay(); else sheets.open(m);
});

addEventListener('resize', () => stage.resize());
derive(); hud.render(); G.dirty = false;
G.start = { idx: idx(7, 3) };
G.helper = createHelper(G);
G.arrows = buildFlowArrows(stage.scene);
G.festival = buildFestival(stage.scene, G.parts);
installShots(G, { derive, sheets, hud, control });
window.__G = G;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!G.frozen) {
    G.time += dt;
    control.update(dt);
    G.helper.update(dt);
    G.festival.sync(G.state, G.time);
    if (G.dirty) { G.dirty = false; derive(); hud.render(); control.setHover(G.hover?.tile ?? null); }
    animateGates(world, G.state, dt);
    animateGardener(G.gardener, dt, G.gp.speed, G.time);
    stage.follow.set(G.gp.x + (G.camShift?.[0] ?? 0), G.gardener.position.y, G.gp.z + (G.camShift?.[1] ?? 0)); // camShift is only used to frame screenshot scenes
    uniforms.uTime.value = G.time;
    G.arrows.sync(G.state, G.irrigation, G.overlay, G.time);
    G.plants.sync(G.state, G.time, dt);
    G.fauna.sync(G.state, G.time, dt, G.weather);
    G.parts.update(dt, G.time, stage.follow);
    stage.update(dt);
  }
  stage.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
void THREE; void SEASONS;

// The player's hands: pointer picking, tool and seed selection, a queue of gardening tasks the gardener walks to and performs,
// and the feedback for each action. Every change to the garden goes through sim/actions.js; this file only decides who walks where.

import * as THREE from 'three';
import * as A from './sim/actions.js';
import { previewGate, isGateTile, gateIdAt } from './sim/irrigation.js';
import { KIND, idx, xyOf, inBounds, heightOf, terraceOf, neighbors4, isWaterKind, PLOT_TILES } from './sim/layout.js';
import { SPECIES } from './sim/species.js';
import { walkable, route, inReach } from './walk.js';
import { setTool, startClip, spoutWorld } from './view/gardener.js';
import { audio } from './audio.js';

export const TOOLS = [
  { id: 'hand', key: '1', label: 'Look', hint: 'Inspect plants and gates; click a gate to change its setting' },
  { id: 'prepare', key: '2', label: 'Dig bed', hint: 'Turn the soil: removes weeds and readies a bed' },
  { id: 'plant', key: '3', label: 'Sow', hint: 'Plant the selected seed on a prepared bed' },
  { id: 'water', key: '4', label: 'Water', hint: 'Pour from the can; the gardener refills at the nearest channel' },
  { id: 'harvest', key: '5', label: 'Harvest', hint: 'Pick ripe produce; early picks cost quality' },
  { id: 'weed', key: '6', label: 'Weed', hint: 'Pull weeds that steal water and nutrients' },
  { id: 'compost', key: '7', label: 'Compost', hint: 'Feed the soil: restores nutrients' },
  { id: 'mulch', key: '8', label: 'Mulch', hint: 'Cover the soil: less evaporation, fewer weeds' },
  { id: 'pest', key: '9', label: 'Pick pests', hint: 'Remove aphids by hand: free, but tiring' },
  { id: 'net', key: '0', label: 'Net', hint: 'Protective netting keeps pests out of a bed' },
  { id: 'spray', key: '-', label: 'Soap spray', hint: 'Treat a heavy infestation; costs soap' },
  { id: 'remove', key: '=', label: 'Clear', hint: 'Pull up a plant you no longer want' },
];

const DO = {
  prepare: (s, i) => A.prepare(s, i),
  plant: (s, i, G) => A.plant(s, i, G.seed),
  water: (s, i) => A.water(s, i),
  compost: (s, i) => A.compost(s, i),
  weed: (s, i) => A.weed(s, i),
  pest: (s, i) => A.removePests(s, i),
  harvest: (s, i) => A.harvest(s, i),
  mulch: (s, i) => A.mulch(s, i),
  net: (s, i) => A.netBed(s, i),
  spray: (s, i) => A.spray(s, i),
  remove: (s, i) => A.removePlant(s, i),
};
const DUR = { prepare: 0.8, plant: 0.7, water: 1.0, harvest: 0.7, weed: 0.7, compost: 0.7, mulch: 0.7, pest: 0.6, net: 0.7, spray: 0.7, remove: 0.6 };
const CLIP = { remove: 'harvest' };
const SPEED = 3.4;
const up = new THREE.Vector3(0, 1, 0);

export function createController(G) {
  const { stage, gardener } = G;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const tasks = [];
  const queued = new Set();
  let cur = null, painting = false, orbit = null, lastToast = 0, pourT = 0;
  const keys = new Set();
  const tmp = new THREE.Vector3(), tgt = new THREE.Vector3();

  // The tile ring under the pointer: green when the action would work, amber when the preview needs attention, red when refused.
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7ad07a, transparent: true, opacity: 0.38, depthWrite: false }));
  ring.renderOrder = 6; ring.visible = false; G.world.group.add(ring);

  const tileOf = () => idx(Math.floor(G.gp.x), Math.floor(G.gp.z));
  const say = (text, kind = 'info') => { if (performance.now() - lastToast > 350 || kind === 'good') { G.ui.toast(text, kind); lastToast = performance.now(); } };

  function pick(ev) {
    const r = stage.renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    let best = null;
    for (const h of [3, 2, 1, 0]) {
      const o = ray.ray.origin, d = ray.ray.direction;
      if (Math.abs(d.y) < 1e-6) continue;
      const t = (h - o.y) / d.y; if (t < 0) continue;
      const x = Math.floor(o.x + d.x * t), z = Math.floor(o.z + d.z * t);
      if (!inBounds(x, z) || heightOf(z) !== h) continue;
      if (!best || t < best.t) best = { t, tile: idx(x, z) };
    }
    return best ? best.tile : null;
  }

  // What would this tool do here? Runs the real action on a copy of the state so the preview can never disagree with the result.
  function check(tool, i) {
    if (i == null) return null;
    if (isGateTile(i)) return { ok: true, gate: gateIdAt(i) };
    if (tool === 'hand') return { ok: !!G.state.plants[i], look: true };
    const fn = DO[tool];
    if (!fn) return null;
    if (!PLOT_TILES.includes(i) && KIND[i] !== 'o') return null;
    const r = fn(structuredClone(G.state), i, G);
    if (!r.ok && tool === 'water' && /empty|can/i.test(r.reason ?? '')) return { ok: true, refill: true };
    return r;
  }

  function setHover(i) {
    const tool = G.tool;
    G.hover = i == null ? null : { tile: i, check: check(tool, i) };
    G.hoverGate = G.hover?.check?.gate ? previewGate(G.state, G.hover.check.gate, G.state.gates[G.hover.check.gate] === 1 ? 0.5 : G.state.gates[G.hover.check.gate] === 0.5 ? 0 : 1) : null;
    if (!G.hover || !G.hover.check) { ring.visible = false; return; }
    const [x, y] = xyOf(i);
    ring.position.set(x + 0.5, heightOf(y) + 0.17, y + 0.5); ring.visible = true;
    ring.material.color.setHex(G.hover.check.gate ? 0x6ab4e8 : G.hover.check.refill ? 0xe8c46a : G.hover.check.ok ? 0x7ad07a : 0xe07a6a);
    G.ui.tip?.();
  }

  function enqueue(task) {
    const key = task.type + ':' + task.tool + ':' + task.tile;
    if (queued.has(key)) return;
    queued.add(key); task.key = key; tasks.push(task);
  }

  function order(tile, tool = G.tool) {
    if (tile == null) return;
    if (isGateTile(tile)) { enqueue({ type: 'gate', tile, tool: 'gate' }); return; }
    if (tool === 'hand') { if (G.state.plants[tile]) G.ui.openSheet('herbarium', { tile }); return; }
    if (tool === 'plant' && !G.seed) { say('Choose a seed from the seed bar first', 'warn'); return; }
    if (!DO[tool] || (!PLOT_TILES.includes(tile) && KIND[tile] !== 'o')) return;
    enqueue({ type: 'act', tool, tile });
  }

  function refillGoal(t) {
    if (!walkable(t)) return false;
    const [, y] = xyOf(t);
    return neighbors4(t).some((n) => isWaterKind(KIND[n]) && terraceOf(xyOf(n)[1]) === terraceOf(y));
  }

  function begin(task) {
    if (task.type === 'act' && task.tool === 'water' && G.state.can.water <= 0.01) {
      tasks.unshift(task); queued.add(task.key); task = { type: 'refill', tool: 'refill', tile: -1, key: 'refill' }; queued.add('refill');
    }
    const from = tileOf();
    let goal;
    if (task.type === 'refill') goal = refillGoal;
    else if (task.type === 'walk') goal = (t) => t === task.tile;
    else goal = (t) => walkable(t) && inReach(t, task.tile);
    const path = route(from, goal);
    if (!path) { say("The gardener can't reach that spot", 'warn'); queued.delete(task.key); return null; }
    return { task, path, step: 1, phase: path.length > 1 ? 'walk' : 'act', t: 0, applied: false };
  }

  function face(x, z, k = 1) {
    const want = Math.atan2(x - G.gp.x, z - G.gp.z);
    let d = want - gardener.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    gardener.rotation.y += d * k;
  }

  function targetPos(tile, out) { const [x, y] = xyOf(tile); return out.set(x + 0.5, heightOf(y) + 0.15, y + 0.5); }

  function apply(task) {
    const i = task.tile, s = G.state;
    if (i >= 0 && s.plants[i]) G.focus = i; // the crop card follows the bed the gardener is working on
    if (task.type === 'refill') {
      const r = A.refill(s);
      if (r.ok) { audio.refill(); G.parts.splash(tmp.set(G.gp.x, gardener.position.y + 0.2, G.gp.z), 8); say('Watering can refilled', 'good'); } else { audio.deny(); say(r.reason ?? 'Nothing to refill', 'warn'); }
      return;
    }
    if (task.type === 'gate') {
      const id = gateIdAt(i); const r = A.cycleGate(s, id);
      audio.gate(); G.ui.toast(`Gate ${id}: ${s.gates[id] === 1 ? 'open' : s.gates[id] === 0.5 ? 'half open' : 'closed'}`, 'info');
      void r; G.changed(); return;
    }
    const tool = task.tool, before = s.tiles[i]?.m ?? 0, r = DO[tool](s, i, G);
    if (!r.ok) { audio.deny(); say(r.reason ?? 'That does not work here', 'warn'); return; }
    const at = targetPos(i, new THREE.Vector3());
    G.plants.flash.set(i, 1);
    switch (tool) {
      case 'prepare': audio.dig(); G.parts.dirt(at, 10); break;
      case 'plant': audio.plant(); G.parts.dirt(at, 5); G.parts.sparkle(at, 4); break;
      case 'water': audio.splash(); G.parts.splash(at, 7); G.ui.floatText(at.clone().setY(at.y + 0.15), `+${Math.round((s.tiles[i].m - before) * 100)}% water`, 'water'); break;
      case 'compost': audio.dig(); G.parts.dirt(at, 8); break;
      case 'weed': case 'pest': audio.snip(); G.parts.dirt(at, 5); break;
      case 'mulch': audio.dig(); break;
      case 'net': audio.click(); break;
      case 'spray': audio.pour(); G.parts.splash(at, 5); break;
      case 'remove': audio.snip(); G.parts.dirt(at, 6); break;
      case 'harvest': {
        audio.harvest(); G.parts.sparkle(at, 14);
        const sp = SPECIES[r.sp]; at.y += 0.4;
        G.ui.fly(at, r.sp);
        say(`+${r.n} ${sp.name}${r.early ? ' (picked early)' : ''}${r.regrows ? ', it will bear again' : ''}`, 'good');
        break;
      }
    }
    G.changed();
  }

  function finish() { queued.delete(cur.task.key); cur = null; G.gp.speed = 0; }

  function update(dt) {
    // keyboard walking: one tile at a time toward the held direction
    if (!cur && !tasks.length && keys.size) {
      const dir = keyDirection();
      if (dir) {
        const [cx, cy] = xyOf(tileOf()), nx = cx + dir[0], ny = cy + dir[1];
        if (inBounds(nx, ny)) tasks.push({ type: 'walk', tool: 'walk', tile: idx(nx, ny), key: 'walk:' + nx + ',' + ny });
      }
    }
    if (!cur && tasks.length) { cur = begin(tasks.shift()); if (!cur) { G.gp.speed = 0; } }
    G.gp.speed = 0;
    if (cur) {
      if (cur.phase === 'walk') {
        const nextTile = cur.path[cur.step], [nx, ny] = xyOf(nextTile);
        const wx = nx + 0.5, wz = ny + 0.5, dx = wx - G.gp.x, dz = wz - G.gp.z, d = Math.hypot(dx, dz), stepLen = SPEED * dt;
        face(wx, wz, 1 - Math.exp(-dt * 14));
        if (d <= stepLen) { G.gp.x = wx; G.gp.z = wz; cur.step += 1; if (cur.step >= cur.path.length) { cur.phase = 'act'; cur.t = 0; } }
        else { G.gp.x += (dx / d) * stepLen; G.gp.z += (dz / d) * stepLen; }
        G.gp.speed = SPEED;
        if (Math.floor(G.time * 6) !== Math.floor((G.time - dt) * 6) && Math.floor(G.time * 6) % 2 === 0) audio.step();
      } else {
        const task = cur.task, tool = task.tool;
        const dur = task.type === 'act' ? DUR[tool] : task.type === 'refill' ? 0.9 : 0.5;
        if (task.type !== 'refill') { targetPos(task.tile, tgt); face(tgt.x, tgt.z, 1 - Math.exp(-dt * 16)); }
        if (cur.t === 0) {
          const clip = task.type === 'refill' ? 'harvest' : task.type === 'gate' ? 'plant' : (CLIP[tool] ?? tool);
          if (task.type === 'act') setTool(gardener, tool); else if (task.type === 'refill') setTool(gardener, 'water'); else setTool(gardener, 'hand');
          startClip(gardener, clip, dur);
        }
        cur.t += dt;
        if (task.type === 'act' && tool === 'water' && gardener.userData.pouring) {
          pourT -= dt;
          if (pourT <= 0) { pourT = 0.028; spoutWorld(gardener, tmp); G.parts.pour(tmp.clone(), tgt.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4)), () => {}); }
        }
        if (!cur.applied && cur.t >= dur * 0.62) { cur.applied = true; apply(task); }
        if (cur.t >= dur) finish();
      }
    }
    if (!tasks.length && !cur) queued.clear();
    gardener.position.x = G.gp.x; gardener.position.z = G.gp.z;
    gardener.position.y += (heightOf(Math.floor(G.gp.z)) - gardener.position.y) * (1 - Math.exp(-dt * 9));
  }

  function keyDirection() {
    const yaw = stage.yaw, fwd = [-Math.sin(yaw), -Math.cos(yaw)], right = [Math.cos(yaw), -Math.sin(yaw)];
    let vx = 0, vz = 0;
    if (keys.has('w') || keys.has('arrowup')) { vx += fwd[0]; vz += fwd[1]; }
    if (keys.has('s') || keys.has('arrowdown')) { vx -= fwd[0]; vz -= fwd[1]; }
    if (keys.has('d') || keys.has('arrowright')) { vx += right[0]; vz += right[1]; }
    if (keys.has('a') || keys.has('arrowleft')) { vx -= right[0]; vz -= right[1]; }
    if (!vx && !vz) return null;
    return Math.abs(vx) > Math.abs(vz) ? [Math.sign(vx), 0] : [0, Math.sign(vz)];
  }

  function selectTool(id) {
    if (!TOOLS.some((t) => t.id === id)) return;
    G.tool = id; audio.click();
    if (!cur) setTool(gardener, id);
    setHover(G.hover?.tile ?? null); G.ui.refresh();
  }

  function attach() {
    const el = stage.renderer.domElement;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      audio.start();
      if (e.button === 2 || e.shiftKey) { orbit = { x: e.clientX, yaw: stage.yawGoal }; el.setPointerCapture(e.pointerId); return; }
      painting = true; el.setPointerCapture(e.pointerId);
      order(pick(e));
    });
    el.addEventListener('pointermove', (e) => {
      if (orbit) { stage.yawGoal = orbit.yaw - (e.clientX - orbit.x) * 0.004; stage.rotate(0); return; }
      const t = pick(e);
      if (t !== (G.hover?.tile ?? null)) { setHover(t); if (painting && t != null && G.tool !== 'hand') order(t); }
    });
    const up = () => { painting = false; orbit = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', () => { setHover(null); G.ui.tip?.(); });
    el.addEventListener('wheel', (e) => { e.preventDefault(); stage.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (G.ui.sheetOpen()) { if (k === 'escape') G.ui.closeSheet(); return; }
      const tool = TOOLS.find((t) => t.key === k);
      if (tool) { selectTool(tool.id); e.preventDefault(); return; }
      if ('wasd'.includes(k) && k.length === 1 || k.startsWith('arrow')) { keys.add(k); e.preventDefault(); return; }
      if (k === 'q') stage.rotate(-0.12); else if (k === 'e') stage.rotate(0.12);
      else if (k === '[') stage.zoomBy(1 / 1.15); else if (k === ']') stage.zoomBy(1.15);
      else if (k === 'r') { if (!cur) { tasks.push({ type: 'refill', tool: 'refill', tile: -1, key: 'refill' }); } }
      else if (k === 'g') G.ui.toggleOverlay();
      else if (k === 'n') G.ui.endDay();
      else if (k === 'c') G.ui.openSheet('calendar');
      else if (k === 'j') G.ui.openSheet('herbarium');
      else if (k === 'y') G.ui.openSheet('diary');
      else if (k === 'm') G.ui.openSheet('market');
      else if (k === 'o') G.ui.openSheet('orders');
      else if (k === 'u') G.ui.openSheet('upgrades');
      else if (k === 'tab') { G.ui.cycleSeed(1); e.preventDefault(); }
    });
    addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => keys.clear());
  }

  return { attach, update, selectTool, order, setHover, busy: () => !!cur || tasks.length > 0, pick, tasks, queueRefill: () => tasks.push({ type: 'refill', tool: 'refill', tile: -1, key: 'refill' }), TOOLS };
}

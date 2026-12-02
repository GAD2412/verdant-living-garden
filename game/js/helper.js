// The garden helper (bought in the Upgrades sheet): a second gardener who walks the same paths and stairs as the player and
// performs real tasks through sim/actions.js: harvest what is ripe, water what is thirsty, refill at the channel.
// Pipeline per task: pick -> route -> walk -> face -> animate -> commit once -> recover. The helper works on its own stamina,
// so each action refunds the energy it spent, but it uses the shared can and reservoir, so it never makes water from nothing.

import * as THREE from 'three';
import * as A from './sim/actions.js';
import { SPECIES } from './sim/species.js';
import { KIND, idx, xyOf, heightOf, terraceOf, neighbors4, isWaterKind, PLOT_TILES } from './sim/layout.js';
import { route, walkable, inReach } from './walk.js';
import { buildGardener, animateGardener, setTool, startClip, spoutWorld } from './view/gardener.js';

const SPEED = 2.9, ACT = 0.9, PAUSE = 0.6;

export function createHelper(G) {
  const body = buildGardener('helper');
  body.scale.setScalar(1.4); body.visible = false;
  G.stage.scene.add(body);
  const pos = { x: 7.5, z: 3.5, speed: 0 }; // beside the cottage door, on the same tile the player starts
  let job = null, idle = 1, pourT = 0, shown = false;
  const tmp = new THREE.Vector3();
  const at = () => idx(Math.floor(pos.x), Math.floor(pos.z));

  const refillGoal = (t) => walkable(t) && neighbors4(t).some((n) => isWaterKind(KIND[n]) && terraceOf(xyOf(n)[1]) === terraceOf(xyOf(t)[1]));

  // the most urgent open job that nobody has claimed: ripe fruit first, then the driest bed
  function choose(s) {
    if (s.can.water < 1) return { kind: 'refill' };
    let best = null, score = 0;
    for (const i of PLOT_TILES) {
      const p = s.plants[i], t = s.tiles[i];
      if (!p || (G.claimed?.has(i))) continue;
      const sp = SPECIES[p.sp];
      const v = p.p >= 1 ? 2 : t.m < sp.moist[1] - 0.12 ? 1 + (sp.moist[1] - t.m) : 0;
      if (v > score) { score = v; best = { kind: p.p >= 1 ? 'harvest' : 'water', tile: i }; }
    }
    return best;
  }

  function start(spec, s) {
    const from = at();
    const goal = spec.kind === 'refill' ? refillGoal : (t) => walkable(t) && inReach(t, spec.tile);
    const path = route(from, goal);
    if (!path) return null;
    if (spec.tile != null) G.claimed.add(spec.tile);
    return { ...spec, path, step: 1, phase: path.length > 1 ? 'walk' : 'act', t: 0 };
  }

  function commit(j, s) {
    const before = s.energy;
    let r;
    if (j.kind === 'refill') { r = A.refill(s); if (r.ok) G.parts.splash(tmp.set(pos.x, body.position.y + 0.2, pos.z), 8); }
    else if (j.kind === 'harvest') r = s.plants[j.tile]?.p >= 1 ? A.harvest(s, j.tile) : { ok: false };
    else r = s.plants[j.tile] ? A.water(s, j.tile) : { ok: false };
    if (r.ok) { s.energy = Math.max(s.energy, before); G.changed(); if (j.tile != null) G.plants.flash.set(j.tile, 1); }
    return r.ok;
  }

  function update(dt) {
    const s = G.state;
    shown = !!s.upgrades?.helper && s.status === 'playing';
    body.visible = shown;
    if (!shown) { job = null; return; }
    G.claimed ??= new Set();
    pos.speed = 0;
    if (!job) {
      idle -= dt;
      if (idle <= 0) { const spec = choose(s); job = spec ? start(spec, s) : null; idle = job ? 0 : PAUSE * 3; }
    } else if (job.phase === 'walk') {
      const [nx, ny] = xyOf(job.path[job.step]);
      const wx = nx + 0.5, wz = ny + 0.5, dx = wx - pos.x, dz = wz - pos.z, d = Math.hypot(dx, dz), step = SPEED * dt;
      body.rotation.y += Math.atan2(Math.sin(Math.atan2(dx, dz) - body.rotation.y), Math.cos(Math.atan2(dx, dz) - body.rotation.y)) * (1 - Math.exp(-dt * 12));
      if (d <= step) { pos.x = wx; pos.z = wz; if (++job.step >= job.path.length) { job.phase = 'act'; job.t = 0; } }
      else { pos.x += (dx / d) * step; pos.z += (dz / d) * step; }
      pos.speed = SPEED;
    } else {
      if (job.t === 0) {
        if (job.tile != null) { const [tx, ty] = xyOf(job.tile); job.face = Math.atan2(tx + 0.5 - pos.x, ty + 0.5 - pos.z); }
        setTool(body, job.kind === 'harvest' ? 'harvest' : 'water');
        startClip(body, job.kind === 'harvest' ? 'harvest' : job.kind === 'refill' ? 'harvest' : 'water', ACT);
      }
      if (job.face != null) body.rotation.y += Math.atan2(Math.sin(job.face - body.rotation.y), Math.cos(job.face - body.rotation.y)) * (1 - Math.exp(-dt * 12));
      job.t += dt;
      if (job.kind === 'water' && body.userData.pouring) {
        pourT -= dt;
        if (pourT <= 0) { pourT = 0.028; const [tx, ty] = xyOf(job.tile); spoutWorld(body, tmp); G.parts.pour(tmp.clone(), new THREE.Vector3(tx + 0.5 + (Math.random() - 0.5) * 0.4, heightOf(ty) + 0.15, ty + 0.5 + (Math.random() - 0.5) * 0.4), () => {}); }
      }
      if (!job.done && job.t > ACT * 0.6) { job.done = true; commit(job, s); }
      if (job.t >= ACT + 0.15) { if (job.tile != null) G.claimed.delete(job.tile); job = null; idle = PAUSE; }
    }
    body.position.x = pos.x; body.position.z = pos.z;
    body.position.y += (heightOf(Math.floor(pos.z)) - body.position.y) * (1 - Math.exp(-dt * 9));
    animateGardener(body, dt, pos.speed, G.time);
  }

  return { update, body, busy: () => !!job };
}

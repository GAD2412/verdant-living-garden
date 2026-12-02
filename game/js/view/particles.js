// Bounded particle pools (one InstancedMesh each): water drops, soil puffs, sparkles, drifting leaves/petals, rain, snow.
// Water drops carry real intent: they fly from the can spout to the target tile and call back when they land.

import * as THREE from 'three';
import { standard } from './materials.js';
import { mulberry32 } from '../sim/rng.js';
import { heightOf } from '../sim/layout.js';

class Pool {
  constructor(scene, geo, mat, size) {
    this.mesh = new THREE.InstancedMesh(geo, mat, size); this.mesh.frustumCulled = false; this.mesh.count = size;
    this.size = size; this.items = Array.from({ length: size }, () => ({ life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), scale: 1, spin: 0, rot: 0, onDone: null, kind: 0 }));
    this.next = 0; this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < size; i++) this.mesh.setMatrixAt(i, this.zero);
    scene.add(this.mesh);
  }
  spawn(init) { const it = this.items[this.next]; this.next = (this.next + 1) % this.size; Object.assign(it, { life: 1, onDone: null, spin: 0, rot: 0, scale: 1, kind: 0 }, init); return it; }
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), eul = new THREE.Euler();

export function buildParticles(scene) {
  const rnd = mulberry32(99);
  const drops = new Pool(scene, new THREE.SphereGeometry(0.055, 6, 5), new THREE.MeshStandardMaterial({ color: 0xb6ecff, roughness: 0.15, emissive: 0x3a9ac8, emissiveIntensity: 0.8 }), 220);
  const puffs = new Pool(scene, new THREE.IcosahedronGeometry(0.05, 0), new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 1 }), 120);
  const sparkles = new Pool(scene, new THREE.OctahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ color: 0xffe27a }), 90);
  const leaves = new Pool(scene, new THREE.PlaneGeometry(0.1, 0.07), new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 1 }), 160);
  const rain = new Pool(scene, new THREE.CylinderGeometry(0.004, 0.004, 0.55, 3), new THREE.MeshBasicMaterial({ color: 0xbfd8ea, transparent: true, opacity: 0.55 }), 500);
  const snow = new Pool(scene, new THREE.SphereGeometry(0.03, 4, 3), new THREE.MeshBasicMaterial({ color: 0xffffff }), 300);
  const pools = [drops, puffs, sparkles, leaves, rain, snow];
  const out = { pools, weather: { rain: 0, snow: 0, leaf: 0, leafColor: new THREE.Color(0xd8892a), center: new THREE.Vector3(15, 2, 11) } };

  // A drop leaves the spout and arcs to the target; `done` fires on impact (the sim already changed; this is the visual).
  out.pour = (from, to, done) => {
    const it = drops.spawn({ pos: from.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.06, 0, (rnd() - 0.5) * 0.06)), life: 1 });
    const T = 0.34 + rnd() * 0.08;
    it.vel.set((to.x - from.x) / T + (rnd() - 0.5) * 0.25, (to.y - from.y) / T + 4.9 * T, (to.z - from.z) / T + (rnd() - 0.5) * 0.25);
    it.ttl = T; it.age = 0; it.onDone = done; it.grav = 9.8; it.scale = 0.8 + rnd() * 0.5; it.drop = true;
  };
  out.splash = (at, n = 5) => { for (let i = 0; i < n; i++) drops.spawn({ pos: at.clone(), vel: new THREE.Vector3((rnd() - 0.5) * 1.1, 1.0 + rnd() * 1.1, (rnd() - 0.5) * 1.1), ttl: 0.4, age: 0, grav: 9.8, scale: 0.6 }); };
  out.dirt = (at, n = 8) => { for (let i = 0; i < n; i++) puffs.spawn({ pos: at.clone(), vel: new THREE.Vector3((rnd() - 0.5) * 1.3, 1.2 + rnd() * 1.4, (rnd() - 0.5) * 1.3), ttl: 0.55, age: 0, grav: 9, scale: 0.5 + rnd() * 0.8, spin: rnd() * 8 }); };
  out.sparkle = (at, n = 10) => { for (let i = 0; i < n; i++) sparkles.spawn({ pos: at.clone(), vel: new THREE.Vector3((rnd() - 0.5) * 1.6, 1 + rnd() * 2.2, (rnd() - 0.5) * 1.6), ttl: 0.7 + rnd() * 0.3, age: 0, grav: 3, scale: 0.5 + rnd() * 0.7, spin: rnd() * 6 }); };
  out.petals = (at, color, n = 6) => { for (let i = 0; i < n; i++) { const it = leaves.spawn({ pos: at.clone(), vel: new THREE.Vector3((rnd() - 0.5) * 0.8, 0.7 + rnd(), (rnd() - 0.5) * 0.8), ttl: 1.6, age: 0, grav: 1.3, scale: 0.8 + rnd() * 0.6, spin: rnd() * 6 }); it.color = color; } };

  const white = new THREE.Color();
  out.update = (dt, time, camTarget) => {
    const groundH = (x, z) => heightOf(Math.max(0, Math.floor(z)));
    for (const pool of pools) {
      for (let i = 0; i < pool.size; i++) {
        const it = pool.items[i];
        if (it.life <= 0) { if (it.dirty) { pool.mesh.setMatrixAt(i, pool.zero); it.dirty = false; } continue; }
        it.dirty = true;
        if (pool === rain || pool === snow) continue;
        it.age += dt; it.vel.y -= (it.grav ?? 0) * dt; it.pos.addScaledVector(it.vel, dt); it.rot += it.spin * dt;
        const done = it.age >= (it.ttl ?? 1);
        if (it.drop && done) { it.life = 0; out.splash(it.pos, 2); if (it.onDone) it.onDone(it.pos); } // the drop lands: a small splash on the soil
        else if (done) it.life = 0;
        const s = it.scale * (pool === sparkles ? 1 - it.age / it.ttl : 1);
        if (it.life > 0) { eul.set(it.rot, it.rot * 0.7, it.rot * 0.3); q.setFromEuler(eul); m4.compose(it.pos, q, sc.setScalar(Math.max(0.001, s))); pool.mesh.setMatrixAt(i, m4); if (it.color) pool.mesh.setColorAt(i, it.color); }
        else pool.mesh.setMatrixAt(i, pool.zero);
      }
      pool.mesh.instanceMatrix.needsUpdate = true; if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
    }
    // ambient weather: a recycling field of rain streaks / snowflakes / falling leaves around the camera focus
    const w = out.weather;
    const field = (pool, density, speed, drift, spread) => {
      const active = Math.floor(pool.size * density);
      for (let i = 0; i < pool.size; i++) {
        const it = pool.items[i];
        if (i >= active) { if (it.life > 0) { it.life = 0; pool.mesh.setMatrixAt(i, pool.zero); } continue; }
        if (it.life <= 0) { it.life = 1; it.pos.set(camTarget.x + (rnd() - 0.5) * spread, camTarget.y + 6 + rnd() * 6, camTarget.z + (rnd() - 0.5) * spread); it.vel.set(drift + (rnd() - 0.5) * 0.4, -speed * (0.8 + rnd() * 0.4), (rnd() - 0.5) * 0.4); it.rot = rnd() * 6; }
        it.pos.addScaledVector(it.vel, dt);
        if (it.pos.y < groundH(it.pos.x, it.pos.z) + 0.02) { it.life = 0; }
        if (pool === rain) { m4.compose(it.pos, q.setFromEuler(eul.set(0, 0, -0.12)), sc.set(1, 1, 1)); }
        else if (pool === snow) { it.pos.x += Math.sin(time * 1.5 + i) * 0.003; m4.makeTranslation(it.pos.x, it.pos.y, it.pos.z); }
        pool.mesh.setMatrixAt(i, it.life > 0 ? m4 : pool.zero);
      }
      pool.mesh.instanceMatrix.needsUpdate = true;
    };
    field(rain, w.rain, 14, 1.2, 42); field(snow, w.snow, 1.4, 0.2, 42);
    // falling leaves reuse the leaf pool slots after the one-shot petals: simple spawn of a few at a time
    if (w.leaf > 0 && rnd() < w.leaf * dt * 8) leaves.spawn({ pos: new THREE.Vector3(camTarget.x + (rnd() - 0.5) * 40, camTarget.y + 7, camTarget.z + (rnd() - 0.5) * 30), vel: new THREE.Vector3(0.6 + rnd() * 0.5, -0.7, (rnd() - 0.5) * 0.4), ttl: 9, age: 0, grav: -0.55, scale: 1.1, spin: 1.5 + rnd() * 2, color: w.leafColor });
  };
  return out;
}

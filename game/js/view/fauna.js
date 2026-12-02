// Wildlife driven by state: bees and butterflies flit between blooming plants (count = state.wildlife.bees),
// ladybugs sit on the tiles the ecology sim says they occupy. Wing flaps are procedural.

import * as THREE from 'three';
import { SPECIES, isBlooming } from '../sim/species.js';
import { xyOf, heightOf } from '../sim/layout.js';
import { mulberry32 } from '../sim/rng.js';

const wingGeo = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.16, 0, 0.1, 0.2, 0, -0.06, 0.06, 0, -0.1], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g;
})();
const bodyGeo = new THREE.CapsuleGeometry(0.018, 0.08, 3, 5);
const TINTS = [0xf0b020, 0xe8704a, 0x6aa0e8, 0xf4f0e0, 0xc880d8];

function makeFlyer(kind, tint) {
  const g = new THREE.Group();
  const wm = new THREE.MeshStandardMaterial({ color: tint, side: THREE.DoubleSide, roughness: 0.7, emissive: tint, emissiveIntensity: 0.18 });
  const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: kind === 'bee' ? 0x3a2a14 : 0x2a2a2a })); body.rotation.x = Math.PI / 2; g.add(body);
  if (kind === 'bee') { const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.025, 6), new THREE.MeshStandardMaterial({ color: 0xf2c420 })); stripe.rotation.x = Math.PI / 2; stripe.position.z = -0.01; g.add(stripe); }
  const s = kind === 'bee' ? 0.55 : 1;
  const wl = new THREE.Mesh(wingGeo, wm), wr = new THREE.Mesh(wingGeo, wm); wl.scale.setScalar(s); wr.scale.set(-s, s, s);
  wl.position.y = wr.position.y = 0.015; g.add(wl, wr); g.userData = { wl, wr, kind };
  return g;
}

export function buildFauna(scene) {
  const rnd = mulberry32(31);
  const group = new THREE.Group(); scene.add(group);
  const flyers = [];
  for (let i = 0; i < 12; i++) { const f = makeFlyer(i < 6 ? 'bee' : 'butterfly', i < 6 ? 0xdcdcdc : TINTS[i % TINTS.length]); f.visible = false; f.userData.goal = new THREE.Vector3(); f.userData.wait = 0; f.userData.seed = rnd() * 10; group.add(f); flyers.push(f); }
  const bugGeo = new THREE.SphereGeometry(0.035, 6, 5);
  const bugMat = new THREE.MeshStandardMaterial({ color: 0xd8382a, roughness: 0.4 });
  const bugs = new THREE.InstancedMesh(bugGeo, bugMat, 16); bugs.count = 0; group.add(bugs);
  const fauna = { flyers, bugs, targets: [] };
  const m4 = new THREE.Matrix4();

  fauna.sync = (state, time, dt, weather) => {
    // blooming plants are the flight targets
    const t = fauna.targets; t.length = 0;
    for (const k of Object.keys(state.plants)) { const i = Number(k), pl = state.plants[i]; if (isBlooming(SPECIES[pl.sp], pl.p)) { const [x, y] = xyOf(i); t.push(new THREE.Vector3(x + 0.5, heightOf(y) + 0.3 + pl.p * 0.5, y + 0.5)); } }
    const calm = !weather || (weather.rain < 0.5 && weather.temp > 8);
    const nBees = calm ? Math.min(6, Math.ceil(state.wildlife.bees / 2)) : 0;
    const nButter = calm && t.length ? Math.min(6, Math.ceil(t.length / 3)) : 0;
    flyers.forEach((f, i) => {
      const bee = f.userData.kind === 'bee', idx = bee ? i : i - 6, on = idx < (bee ? nBees : nButter) && t.length > 0;
      f.visible = on; if (!on) return;
      const u = f.userData;
      if (u.wait > 0) u.wait -= dt;
      if (u.wait <= 0 && (f.position.distanceTo(u.goal) < 0.25 || u.goal.lengthSq() === 0)) {
        u.goal.copy(t[Math.floor(rnd() * t.length)]); u.wait = bee ? 0.5 + rnd() * 1.2 : 0.8 + rnd() * 2.2;
        if (f.position.lengthSq() === 0) f.position.copy(u.goal).add(new THREE.Vector3(rnd() * 3 - 1.5, 1, rnd() * 3 - 1.5));
      }
      const spd = bee ? 2.6 : 1.3;
      const to = u.goal.clone().sub(f.position); const dist = to.length();
      if (dist > 0.1 && u.wait <= 0.0001 || dist > 0.3) {
        to.normalize().multiplyScalar(spd * dt); f.position.add(to);
        f.position.y += Math.sin(time * (bee ? 9 : 3) + u.seed) * (bee ? 0.004 : 0.012);
        f.position.x += Math.sin(time * 1.7 + u.seed) * 0.006; f.position.z += Math.cos(time * 1.3 + u.seed) * 0.006;
        f.rotation.y = Math.atan2(to.x, to.z);
      }
      const flap = Math.sin(time * (bee ? 90 : 18) + u.seed) * (dist > 0.3 ? 0.9 : 0.35);
      u.wl.rotation.z = flap; u.wr.rotation.z = -flap;
    });
    const L = state.wildlife.ladybugs; bugs.count = Math.min(L.length * 2, 16);
    for (let n = 0; n < bugs.count; n++) { const i = L[n >> 1], [x, y] = xyOf(i); bugs.setMatrixAt(n, m4.makeTranslation(x + 0.3 + (n & 1) * 0.4, heightOf(y) + 0.32 + Math.sin(time + n) * 0.01, y + 0.5)); }
    bugs.instanceMatrix.needsUpdate = true;
  };
  return fauna;
}

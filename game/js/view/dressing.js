// Garden dressing: living plants on the stone terrace walls (ivy curtains, flowering bushes along the foot and the lip).
// Purely visual and tied to no tile: it only softens the grey retaining walls and adds colour. Colours come from a fixed palette.

import * as THREE from 'three';
import { GeoBuilder, V, col } from './geo.js';
import { vegMaterial } from './materials.js';
import { W } from '../sim/layout.js';

const TAU = Math.PI * 2;
const BLOSSOM = [0xe94368, 0xf6a8c4, 0xffd34e, 0xffffff, 0xb08af0, 0xff8a4a, 0xf2f0e0];

// wall runs: [z, top height, bottom height] (the face looks toward +z, the camera)
const RUNS = [[6, 3, 2], [12, 2, 1], [18, 1, 0], [22, 0, -0.9]];

export function buildDressing(world, g, rnd) {
  const leaf = new GeoBuilder();
  for (let k = 0; k < 9; k++) {
    const a = Math.PI / 2 + (k - 4) * 0.34, len = 0.3 + 0.12 * ((k * 7) % 3);
    leaf.leaf(V(Math.cos(a) * 0.04, 0.02 * (k % 3), 0), a, 0.25 - (k % 3) * 0.25, len, 0.2, 0.9, col(0x2f7a3a), col(0x74c04c), { shape: 'round', wave: 1.4, fold: 0.4, seg: 4 });
  }
  // blossoms: five stems each ending in a flat five-petal flower with a golden eye (tinted per clump)
  const bloom = new GeoBuilder();
  for (let k = 0; k < 5; k++) {
    const a = Math.PI / 2 + (k - 2) * 0.5, x = Math.cos(a) * 0.22, z = 0.12 + Math.sin(a) * 0.1, h = 0.2 + 0.07 * (k % 3), top = V(x, h, z);
    bloom.tube([V(x * 0.3, 0, 0.05), V(x * 0.7, h * 0.6, z * 0.7), top], 0.01, 0.007, col(0x3f7a30), col(0x5a9a3a), 3);
    for (let j = 0; j < 5; j++) bloom.petal(top, j * TAU / 5 + k, 0.55, 0.075, 0.04, 0.25, col(0xffffff), col(0xf4f4f4));
    bloom.ball(top.clone().add(V(0, 0.012, 0)), 0.025, 0.02, 0.025, col(0xf5c42a), col(0xd8a21a), { w: 5, h: 3 });
  }
  const slots = [];
  for (const [z, top, bot] of RUNS) {
    const h = top - bot;
    for (let x = 0.4; x < W - 0.2; x += 0.85) {
      const pass = [0.2, 0.6, 0.9]; // low flowering bush, ivy curtain, lip
      for (const f of pass) if (rnd() < (f === 0.2 ? 0.7 : f === 0.6 ? 0.5 : 0.35)) slots.push([x + (rnd() - 0.5) * 0.3, bot + h * f * (0.9 + 0.2 * rnd()) + (f === 0.2 ? 0.05 : 0), z + 0.13, 0.9 + rnd() * 0.7, f === 0.2 ? 1.25 : 1, f === 0.2 || rnd() < 0.25]);
    }
  }
  const mat = vegMaterial({ instanced: true, strength: 0.7 });
  const leaves = new THREE.InstancedMesh(leaf.bake(), mat, slots.length), blooms = new THREE.InstancedMesh(bloom.bake(), vegMaterial({ instanced: true, strength: 0.5 }), slots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  slots.forEach(([x, y, z, sc, up, flowers], i) => {
    p.set(x, y, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (rnd() - 0.5) * 0.5); s.set(sc, sc * up, sc);
    m.compose(p, q, s); leaves.setMatrixAt(i, m);
    blooms.setMatrixAt(i, flowers ? m : m.compose(p, q, s.set(0, 0, 0))); // ivy-only clumps get no blossoms
    leaves.setColorAt(i, c.setRGB(0.8 + rnd() * 0.3, 0.9 + rnd() * 0.2, 0.7 + rnd() * 0.3));
    blooms.setColorAt(i, c.setHex(BLOSSOM[Math.floor(rnd() * BLOSSOM.length)]));
  });
  leaves.castShadow = true; g.add(leaves, blooms);
  world.dressing = { leaves, blooms };
}

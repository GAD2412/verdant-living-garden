// The Grand Bloom Festival dressing: appears when the campaign is won. Every display is drawn from the real final state:
// one crate per species the player grew (heaped by how many were harvested), flower tubs for the species that bloomed,
// one gold lantern per festival star, banners and visitors. Nothing here changes the simulation.

import * as THREE from 'three';
import { standard } from './materials.js';
import { buildGardener, setTool } from './gardener.js';
import { BAND } from '../ui/itemIcons.js';

const TAU = Math.PI * 2;
const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const colored = (hex) => standard(new THREE.Color(hex).getHex(), { roughness: 0.55 });

export function buildFestival(scene, parts) {
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const dyn = new THREE.Group(); group.add(dyn);
  const wood = standard(0x9a6e42), dark = standard(0x5e4026);
  const flag = [0xd5483a, 0xf0b028, 0x4a9a5a, 0x4a8ad0, 0xe86aa0];

  // banners: tall poles with hanging pennants, fixed
  for (const x of [19.5, 28.2]) {
    group.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.2, 6), dark, x, 1.6, 21.6));
    for (let k = 0; k < 3; k++) { const f = mesh(new THREE.BoxGeometry(0.5, 0.9, 0.03), colored(flag[(k + (x > 24 ? 2 : 0)) % 5]), x + (x > 24 ? -0.28 : 0.28), 2.6 - k * 0.95, 21.6); group.add(f); }
  }
  // bunting between the poles
  for (let i = 0; i < 18; i++) {
    const t = i / 17, x = 19.5 + t * 8.7, sag = Math.sin(t * Math.PI) * 0.55;
    const p = mesh(new THREE.ConeGeometry(0.13, 0.3, 3), colored(flag[i % 5]), x, 2.95 - sag, 21.6); p.rotation.x = Math.PI; group.add(p);
  }

  // flower arch: two posts and a curved band of blossoms between the stalls and the pond
  for (const x of [19.9, 21.3]) group.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.4, 6), dark, x, 1.2, 20.6));
  for (let i = 0; i <= 12; i++) { const t = i / 12, x = 19.9 + t * 1.4, y = 2.35 + Math.sin(t * Math.PI) * 0.45; group.add(mesh(new THREE.SphereGeometry(0.15, 8, 6), colored([0xe94368, 0xf6a8c4, 0xffd34e, 0xffffff][i % 4]), x, y, 20.6)); group.add(mesh(new THREE.SphereGeometry(0.11, 6, 5), standard(0x3f9a3a), x, y - 0.12, 20.6)); }
  let key = '';
  const visitors = [];
  for (let i = 0; i < 3; i++) { const v = buildGardener('helper'); v.scale.setScalar(1.3); v.rotation.y = 3.14 + (i - 1) * 0.5; v.position.set([21.2, 22.5, 28.5][i], 0, 21.7); setTool(v, 'hand'); group.add(v); visitors.push(v); }

  let nextConfetti = 0;
  function sync(state, time) {
    const on = state.status !== 'playing';
    group.visible = on;
    if (!on) return;
    // confetti of petals drifting over the stalls
    if (parts && time > nextConfetti) { nextConfetti = time + 0.12; const hex = [0xe94368, 0xf6a8c4, 0xffd34e, 0xb08af0, 0xff8a4a, 0xffffff][Math.floor(Math.random() * 6)]; parts.petals(new THREE.Vector3(21 + Math.random() * 8, 3.2 + Math.random() * 0.8, 19.5 + Math.random() * 2.5), new THREE.Color(hex), 2); }
    for (const [i, v] of visitors.entries()) { v.userData.armR && (v.userData.armR.rotation.x = -0.4 + Math.sin(time * 1.6 + i) * 0.15); v.position.y = 0; }
    const grown = Object.entries(state.stats.grown).sort((a, b) => b[1] - a[1]);
    const k = grown.map(([id, n]) => id + n).join() + Object.keys(state.stats.bloomed).join() + (state.festival?.stars ?? 0);
    if (k === key) return;
    key = k;
    dyn.clear();
    // crates on the two stalls' tables (x 23.3-25.1 and 25.7-27.5, y 19.4-20.2)
    grown.slice(0, 8).forEach(([id, n], c) => {
      const x = 23.5 + (c % 4) * 1.0 + (c % 4 > 1 ? 0.25 : 0), z = 19.55 + Math.floor(c / 4) * 0.45, hex = BAND[id] ?? '#7ab648';
      dyn.add(mesh(new THREE.BoxGeometry(0.42, 0.14, 0.34), wood, x, 0.57, z));
      const heap = Math.min(10, 2 + Math.round(n / 4));
      for (let b = 0; b < heap; b++) { const a = b * 2.4, r = 0.09 * Math.sqrt(b % 4 + 1) * 0.8; dyn.add(mesh(new THREE.SphereGeometry(id === 'pumpkin' || id === 'cabbage' ? 0.1 : 0.065, 8, 6), colored(hex), x + Math.cos(a) * r, 0.7 + (b > 5 ? 0.07 : 0.0), z + Math.sin(a) * r * 0.8)); }
    });
    // flower tubs in front of the stalls: one per species that bloomed
    Object.keys(state.stats.bloomed).slice(0, 7).forEach((id, c) => {
      const x = 20.4 + c * 1.25, z = 20.95, hex = BAND[id] ?? '#e86aa0';
      dyn.add(mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.32, 10), wood, x, 0.16, z));
      dyn.add(mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 10), standard(0x4a3426), x, 0.33, z));
      for (let b = 0; b < 7; b++) { const a = b * 0.9, r = 0.2 * Math.sqrt((b + 1) / 7); const h = 0.5 + 0.12 * (b % 3);
        dyn.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, h - 0.33, 4), standard(0x3f7a30), x + Math.cos(a) * r, 0.33 + (h - 0.33) / 2, z + Math.sin(a) * r));
        dyn.add(mesh(new THREE.SphereGeometry(0.085, 8, 6), colored(hex), x + Math.cos(a) * r, h + 0.02, z + Math.sin(a) * r)); }
    });
    // gold lanterns, one per star earned
    for (let s = 0; s < (state.festival?.stars ?? 0); s++) { const x = 22.5 + s * 1.6, l = mesh(new THREE.OctahedronGeometry(0.22), standard(0xf2c22e, { emissive: 0xf2a41e, emissiveIntensity: 0.6 }), x, 3.35, 21.6); dyn.add(l); dyn.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 3), dark, x, 3.7, 21.6)); }
  }
  void TAU;
  return { sync, group };
}

// The gardener: a hierarchical figure (hips > torso > head/arms, legs) with a straw hat and a held tool.
// Animation is procedural: a walk cycle driven by speed, and short action clips (water, plant, dig, harvest, weed).

import * as THREE from 'three';
import { standard } from './materials.js';
import { clamp, smooth } from '../sim/rng.js';

const skin = standard(0xe8b890), trousers = standard(0x5b6b8c), boot = standard(0x4a3426), band = standard(0xc8483a), apron = standard(0xf3e8cc), glove = standard(0xd8a838), cheek = standard(0xe98d7a), hairM = standard(0x6a3a22);
const PALETTES = { player: [standard(0x3f9a6a), standard(0xe8c870)], helper: [standard(0xd2693f), standard(0x7aa8d8)] };

function limb(len, r0, r1, mat) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 7), mat); m.position.y = -len / 2; m.castShadow = true; g.add(m);
  return g;
}

export function buildGardener(who = 'player') {
  const [shirt, hatMat] = PALETTES[who];
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.62; root.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.3, 5, 10), shirt); body.position.y = 0.26; body.castShadow = true; torso.add(body);
  const ap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.06), apron); ap.position.set(0, 0.22, 0.15); torso.add(ap);
  for (const x of [-0.1, 0.1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.3, 0.02), apron); st.position.set(x, 0.42, 0.14); st.rotation.z = -x * 1.2; torso.add(st); }
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.05), standard(0xb8864e)); pouch.position.set(0.1, 0.12, 0.19); torso.add(pouch);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.04, 12), standard(0x6a4a2c)); belt.position.y = 0.1; torso.add(belt);
  const head = new THREE.Group(); head.position.y = 0.66; torso.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), skin); face.castShadow = true; head.add(face);
  for (const x of [-0.055, 0.055]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), standard(0x2a2018)); e.position.set(x, 0.015, 0.135); head.add(e); }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), skin); nose.position.set(0, -0.015, 0.152); head.add(nose);
  for (const x of [-0.09, 0.09]) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), cheek); c.scale.set(1, 0.7, 0.4); c.position.set(x, -0.04, 0.128); head.add(c); }
  const braid = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.16, 3, 6), hairM); braid.position.set(0, -0.1, -0.15); head.add(braid);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), standard(0x6a3a22)); hair.position.set(0, 0.015, -0.015); head.add(hair);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.025, 20), hatMat); brim.position.y = 0.1; brim.castShadow = true; head.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.12, 14), hatMat); crown.position.y = 0.17; head.add(crown);
  const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.03, 14), band); hb.position.y = 0.13; head.add(hb);
  const armL = limb(0.4, 0.045, 0.04, shirt), armR = limb(0.4, 0.045, 0.04, shirt);
  armL.position.set(-0.23, 0.5, 0); armR.position.set(0.23, 0.5, 0); torso.add(armL, armR);
  for (const a of [armL, armR]) { const h = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), glove); h.position.y = -0.4; a.add(h); const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.05, 0.06, 8), glove); cuff.position.y = -0.34; a.add(cuff); }
  const legL = limb(0.5, 0.06, 0.05, trousers), legR = limb(0.5, 0.06, 0.05, trousers);
  legL.position.set(-0.09, 0, 0); legR.position.set(0.09, 0, 0); hips.add(legL, legR);
  for (const l of [legL, legR]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.22), boot); b.position.set(0, -0.5, 0.04); b.castShadow = true; l.add(b); const cf = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.065, 0.1, 7), boot); cf.position.y = -0.42; l.add(cf); }
  // held tool lives in the right hand
  const tool = new THREE.Group(); tool.position.set(0, -0.4, 0.05); armR.add(tool);
  root.scale.setScalar(1.05);
  root.userData = { hips, torso, head, armL, armR, legL, legR, tool, phase: 0, clip: null, clipT: 0, tools: {}, spout: new THREE.Object3D() };
  buildTools(root.userData);
  setTool(root, 'hand');
  return root;
}

const wood = standard(0x9a6e42), metal = standard(0xb8bec2, { metalness: 0.4, roughness: 0.4 }), tinC = standard(0x4a90b8, { metalness: 0.3, roughness: 0.5 });
function buildTools(d) {
  const mk = (name, parts) => { const g = new THREE.Group(); g.visible = false; parts(g); d.tool.add(g); d.tools[name] = g; return g; };
  mk('hand', () => {});
  mk('can', (g) => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 12), tinC); body.position.set(0, -0.02, 0.1); body.castShadow = true; g.add(body);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.3, 6), tinC); spout.position.set(0, 0.05, 0.3); spout.rotation.x = Math.PI / 2 - 0.55; g.add(spout);
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.02, 0.04, 8), metal); rose.position.set(0, 0.17, 0.43); rose.rotation.x = Math.PI / 2 - 0.55; g.add(rose);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 5, 10, Math.PI), tinC); handle.position.set(0, 0.07, -0.02); handle.rotation.set(0, Math.PI / 2, 0); g.add(handle);
    d.spout.position.set(0, 0.17, 0.46); g.add(d.spout);
  });
  // a spade: long ash handle, T grip, steel blade
  mk('trowel', (g) => { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.55, 6), wood); h.rotation.x = Math.PI / 2; h.position.z = 0.15; g.add(h); const grip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.025), wood); grip.position.z = -0.12; g.add(grip); const bl = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.01, 0.2), metal); bl.position.z = 0.5; bl.rotation.x = 0.35; bl.castShadow = true; g.add(bl); });
  mk('seeds', (g) => { const bag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.05), standard(0xe8d5a8)); bag.position.z = 0.06; g.add(bag); const lab = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.055), standard(0x4f8f3a)); lab.position.z = 0.06; g.add(lab); });
  mk('compost', (g) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.15, 8), standard(0x5a3f2a)); b.position.z = 0.1; g.add(b); });
  mk('shears', (g) => { for (const s of [-1, 1]) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.005, 0.2), metal); bl.position.set(s * 0.012, 0, 0.18); bl.rotation.y = s * 0.06; g.add(bl); const hd = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.1), standard(0xc8483a)); hd.position.set(s * 0.03, 0, 0.0); g.add(hd); } });
  mk('mulch', (g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.14), standard(0xb8934a)); b.position.z = 0.1; g.add(b); });
  mk('net', (g) => { const n = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshStandardMaterial({ color: 0xeeeeee, wireframe: true })); n.position.z = 0.1; g.add(n); });
  mk('basket', (g) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.12, 10), standard(0xb8864e)); b.position.z = 0.1; g.add(b); const hnd = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.01, 4, 10, Math.PI), standard(0x8a6038)); hnd.position.set(0, 0.06, 0.1); g.add(hnd); });
  mk('soap', (g) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.18, 8), standard(0xe86aa0)); b.position.z = 0.1; b.rotation.x = Math.PI / 2; g.add(b); });
}

const TOOL_FOR = { prepare: 'trowel', plant: 'seeds', water: 'can', compost: 'compost', weed: 'shears', harvest: 'basket', mulch: 'mulch', net: 'net', pest: 'shears', spray: 'soap', hand: 'hand' };
export function setTool(g, tool) {
  const d = g.userData; d.toolName = tool;
  const want = TOOL_FOR[tool] ?? 'hand';
  for (const [k, v] of Object.entries(d.tools)) v.visible = k === want;
}

export function startClip(g, clip, dur) { g.userData.clip = clip; g.userData.clipT = 0; g.userData.clipDur = dur; }
export const clipActive = (g) => !!g.userData.clip;

// Advance animation. `speed` is the current ground speed (0 = standing); returns the world position of the can spout while pouring.
export function animateGardener(g, dt, speed, time) {
  const d = g.userData;
  d.phase += dt * speed * 5.6;
  const walk = clamp(speed / 2.2, 0, 1), sw = Math.sin(d.phase) * 0.7 * walk;
  d.legL.rotation.x = sw; d.legR.rotation.x = -sw;
  d.hips.position.y = 0.62 + Math.abs(Math.cos(d.phase)) * 0.035 * walk + Math.sin(time * 1.6) * 0.004 * (1 - walk);
  d.torso.rotation.x = 0.06 * walk; d.torso.rotation.z = Math.sin(d.phase) * 0.04 * walk;
  d.head.rotation.y = Math.sin(time * 0.7) * 0.15 * (1 - walk);
  d.armL.rotation.x = -sw * 0.8 * (0.7); d.armR.rotation.x = sw * 0.8 * 0.5 - 0.35;
  d.armL.rotation.z = 0.05; d.armR.rotation.z = -0.05;
  d.armR.rotation.y = 0; d.tool.rotation.set(0.25, 0, 0);
  g.userData.pouring = 0;
  if (d.clip) {
    d.clipT += dt; const f = clamp(d.clipT / d.clipDur, 0, 1), arc = Math.sin(f * Math.PI);
    switch (d.clip) {
      case 'water': d.torso.rotation.x = 0.35 * arc; d.armR.rotation.x = -1.35 * smooth(clamp(f * 3, 0, 1)); d.tool.rotation.x = 0.25 + 0.9 * smooth(clamp((f - 0.15) * 3, 0, 1)) * (f < 0.85 ? 1 : 1 - (f - 0.85) / 0.15); g.userData.pouring = f > 0.2 && f < 0.85 ? 1 : 0; break;
      // dig: two hard strikes with the spade, the body driving down on each
      case 'prepare': { const hit = Math.abs(Math.sin(f * Math.PI * 2)); d.torso.rotation.x = 0.25 + 0.35 * hit; d.armR.rotation.x = -2.1 + 1.6 * hit; d.armL.rotation.x = -1.8 + 1.4 * hit; d.hips.position.y -= 0.05 * hit; d.tool.rotation.x = 0.9 * hit; break; }
      // sow: crouch low, one hand opens above the soil and lets the seed fall
      case 'plant': { const k = smooth(clamp(f * 3, 0, 1)) * (f > 0.8 ? 1 - (f - 0.8) / 0.2 : 1); d.hips.position.y -= 0.16 * k; d.legL.rotation.x = d.legR.rotation.x = -0.9 * k; d.torso.rotation.x = 0.7 * k; d.armR.rotation.x = -1.3 * k + Math.sin(f * 30) * 0.12 * k; d.armL.rotation.x = -0.9 * k; break; }
      // weed: stoop, grab, then a sharp upward pull with the whole body
      case 'weed': { const pull = f > 0.45 ? smooth(clamp((f - 0.45) * 5, 0, 1)) : 0, k = Math.sin(clamp(f, 0, 1) * Math.PI); d.torso.rotation.x = 0.75 * k - 0.35 * pull; d.armR.rotation.x = -1.5 + 1.1 * pull; d.armL.rotation.x = -1.2 + 0.9 * pull; d.hips.position.y -= 0.1 * k; break; }
      // harvest: reach for the fruit, snip, and bring it to the basket at the hip
      case 'harvest': { const reach = smooth(clamp(f * 2.4, 0, 1)), back = f > 0.55 ? smooth(clamp((f - 0.55) * 3, 0, 1)) : 0; d.torso.rotation.x = 0.45 * arc; d.armR.rotation.x = -1.6 * reach * (1 - back) - 0.2 * back; d.armL.rotation.x = -0.4 - 0.8 * reach * (1 - back); d.armR.rotation.z = -0.25 * reach; break; }
      // compost, mulch, net, pest, spray: a sweeping scatter
      case 'compost': case 'mulch': case 'net': case 'pest': case 'spray': d.torso.rotation.x = 0.45 * arc; d.armR.rotation.x = -1.1 - 0.5 * arc; d.armR.rotation.z = -0.35 * Math.sin(f * Math.PI * 3); d.armL.rotation.x = -0.5 * arc; break;
      case 'cheer': d.armL.rotation.x = d.armR.rotation.x = -2.6 + Math.sin(f * 24) * 0.25; break;
    }
    if (f >= 1) d.clip = null;
  }
}

export function spoutWorld(g, out) { return g.userData.spout.getWorldPosition(out); }

// A faint silhouette drawn only where plants hide the gardener, so the player can always find and read them.
export function addSilhouette(g) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.38, depthFunc: THREE.GreaterDepth, depthWrite: false });
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) { const ghost = new THREE.Mesh(m.geometry, mat); ghost.renderOrder = 10; m.add(ghost); }
}

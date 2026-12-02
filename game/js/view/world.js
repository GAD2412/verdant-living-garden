// Static world: terraced slabs with dry-stone walls, paths, raised beds, stone channels with animated water,
// reservoir and pond, bridges, cottage, greenhouse, market, trellises, trees and grass. Seasons recolour shared materials.

import { buildDressing } from './dressing.js';
import * as THREE from 'three';
import { GeoBuilder, V, col, curve } from './geo.js';
import { vegMaterial, vertexStandard, standard, waterMaterial, uniforms } from './materials.js';
import { W, H, KIND, GRID, idx, xyOf, heightOf, PLOT_TILES, CHANNEL_TILES, CHANNEL_DIST, DOWNSTREAM, GATES, isChannelKind, isWaterKind, TERRACE_ROWS, POND_TILES } from '../sim/layout.js';
import { mulberry32, clamp } from '../sim/rng.js';

const TAU = Math.PI * 2;
const SEASON_LOOK = [
  // sky, fog, sun colour, hemi sky, hemi ground, grass tint, canopy tint, sun intensity
  { sky: 0xbfe3f0, sun: 0xfff1d0, hemiS: 0xcfe8ff, hemiG: 0x8a9a6a, grass: 0x9fd060, leaf: 0x86c25a, sunI: 2.6 },
  { sky: 0x9fd6ee, sun: 0xffe9b8, hemiS: 0xbfe0ff, hemiG: 0x8f8f50, grass: 0xa8c850, leaf: 0x5aa83a, sunI: 3.0 },
  { sky: 0xb4d4e8, sun: 0xffd9a0, hemiS: 0xe2e8f0, hemiG: 0x8a7040, grass: 0xb0b84c, leaf: 0xe0832a, sunI: 2.6 },
  { sky: 0xd6e2ee, sun: 0xe8f0ff, hemiS: 0xdce8f6, hemiG: 0x9aa4b0, grass: 0xe8eef2, leaf: 0xb0bcc0, sunI: 1.9 },
];

export function buildWorld(scene) {
  const world = { group: new THREE.Group(), anim: [], season: 0 };
  scene.add(world.group);
  const g = world.group;
  const rnd = mulberry32(2024);

  const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const canopyMat = vegMaterial({ strength: 0.5 }); canopyMat.vertexColors = true;
  world.grassMat = grassMat; world.canopyMat = canopyMat;

  // ---- Terrace slabs and stone walls
  const slab = new GeoBuilder();
  const terraces = [[0, 6, 3], [6, 12, 2], [12, 18, 1], [18, 22, 0]];
  for (const [y0, y1, h] of terraces) {
    for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
      const k = KIND[idx(x, y)];
      const base = 0.88 + 0.12 * rnd();
      const c = new THREE.Color(0xffffff).multiplyScalar(base);
      quad(slab, x, h, y, c);
    }
  }
  function quad(b, x, h, y, c) {
    const i = b.n;
    b._vert(x, h, y, c); b._vert(x + 1, h, y, c); b._vert(x, h, y + 1, c); b._vert(x + 1, h, y + 1, c);
    b.idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
  }
  const slabMesh = new THREE.Mesh(slab.bake(), grassMat); slabMesh.receiveShadow = true; g.add(slabMesh);

  // walls: stone blocks as instances
  const blockGeo = new THREE.BoxGeometry(1, 1, 1);
  const stoneMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const blocks = [];
  const wallRun = (x0, z0, x1, z1, hTop, hBot) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 0.55);
    const rows = Math.max(1, Math.round((hTop - hBot) / 0.28));
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
      const f = (i + 0.5 + (r % 2) * 0.5) / n; if (f > 1) continue;
      blocks.push([x0 + (x1 - x0) * f, hBot + (r + 0.5) * ((hTop - hBot) / rows), z0 + (z1 - z0) * f, len / n * 1.02, (hTop - hBot) / rows * 0.98, 0.22 + 0.06 * rnd(), Math.atan2(z1 - z0, x1 - x0)]);
    }
  };
  for (const [z, hTop, hBot] of [[6, 3, 2], [12, 2, 1], [18, 1, 0]]) wallRun(0, z, W, z, hTop, hBot);
  wallRun(0, 22, W, 22, 0, -0.9); wallRun(0, 0, W, 0, 3, -0.9);
  const sideWall = (x) => { for (const [z0, z1, h] of [[0, 6, 3], [6, 12, 2], [12, 18, 1], [18, 22, 0]]) wallRun(x, z0, x, z1, h, -0.9); };
  sideWall(0); sideWall(W);
  const stones = new THREE.InstancedMesh(blockGeo, stoneMat, blocks.length); stones.castShadow = stones.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), cc = new THREE.Color();
  blocks.forEach((b, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -b[6]);
    // blocks facing outward: swap thickness and length is already along the wall direction
    m4.compose(p.set(b[0], b[1], b[2]), q, s.set(b[3], b[4], b[5]));
    stones.setMatrixAt(i, m4);
    const t = 0.62 + 0.3 * rnd();
    stones.setColorAt(i, cc.set(0xc9a982).multiplyScalar(t * 0.95));
  });
  g.add(stones);
  buildDressing(world, g, rnd);

  // ---- Paths and stair steps
  const pathB = new GeoBuilder();
  for (let i = 0; i < W * H; i++) {
    const k = KIND[i]; if (k !== '=' && k !== '^' && k !== 'F' && k !== 'M') continue;
    const [x, y] = xyOf(i), h = heightOf(y) + 0.012;
    const t = 0.82 + 0.16 * rnd(), c = new THREE.Color(k === 'F' ? 0xa07040 : 0xd6aa78).multiplyScalar(t); // warm terracotta-sand paths
    quad(pathB, x + 0.02, h, y + 0.02, c);
    const j = pathB.n; // inset the quad to leave soft grass seams: shrink by adjusting the last four vertices
    for (let v = 1; v <= 4; v++) { const o = (j - v) * 3; pathB.pos[o] += (pathB.pos[o] % 1 > 0.5 ? -0.04 : 0); pathB.pos[o + 2] += (pathB.pos[o + 2] % 1 > 0.5 ? -0.04 : 0); }
  }
  const pathMesh = new THREE.Mesh(pathB.bake(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); pathMesh.receiveShadow = true; g.add(pathMesh);

  // ---- Raised beds: soil boxes (instanced, colour = moisture) inside wooden frames
  const bedGeo = new THREE.BoxGeometry(0.9, 0.12, 0.9);
  const soil = new THREE.InstancedMesh(bedGeo, new THREE.MeshStandardMaterial({ roughness: 1 }), PLOT_TILES.length);
  soil.receiveShadow = true; g.add(soil);
  const bedIndex = new Map();
  PLOT_TILES.forEach((tile, n) => {
    const [x, y] = xyOf(tile); bedIndex.set(tile, n);
    soil.setMatrixAt(n, m4.makeTranslation(x + 0.5, heightOf(y) + 0.06, y + 0.5));
    soil.setColorAt(n, cc.set(0x6f4a30));
  });
  world.soil = soil; world.bedIndex = bedIndex;
  const frame = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.16, 0.05), standard(0x8c5e38), PLOT_TILES.length * 4);
  frame.castShadow = true; frame.receiveShadow = true;
  PLOT_TILES.forEach((tile, n) => {
    const [x, y] = xyOf(tile), h = heightOf(y) + 0.08;
    for (let k = 0; k < 4; k++) {
      const ang = k * Math.PI / 2, ox = Math.cos(ang) * 0.475, oz = Math.sin(ang) * 0.475;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang + Math.PI / 2);
      m4.compose(p.set(x + 0.5 + ox, h, y + 0.5 + oz), q, s.set(0.97, 1, 1));
      frame.setMatrixAt(n * 4 + k, m4);
    }
    frame.setColorAt(n * 4, cc.setRGB(1, 1, 1));
  });
  g.add(frame);
  // weed / mulch overlays are instanced planes toggled by scale
  world.tuft = new THREE.InstancedMesh(new THREE.ConeGeometry(0.06, 0.24, 4), vegMaterial({ instanced: true }), PLOT_TILES.length * 4);
  world.tuft.geometry = tuftGeometry();
  world.tuft.count = 0; g.add(world.tuft);
  world.mulchMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.88, 0.04, 0.88), standard(0xb8934a, { roughness: 1 }), PLOT_TILES.length);
  world.mulchMesh.count = 0; g.add(world.mulchMesh);

  // ---- Channels (stone troughs), water, gates, waterfalls
  const trough = new GeoBuilder();
  const waterB = new GeoBuilder(); const flowAttr = [];
  const chanSet = new Set(CHANNEL_TILES);
  for (const i of CHANNEL_TILES) {
    const [x, y] = xyOf(i), h = heightOf(y);
    const c1 = new THREE.Color(0.7, 0.68, 0.62);
    trough.ball; // keep builder alive
    box(trough, x, h, y, 1, 0.1, 1, c1);
    // water surface quad with per-vertex flow attribute
    const n0 = waterB.n;
    const hw = h + 0.075;
    waterB._vert(x + 0.06, hw, y + 0.06, col(0xffffff)); waterB._vert(x + 0.94, hw, y + 0.06, col(0xffffff));
    waterB._vert(x + 0.06, hw, y + 0.94, col(0xffffff)); waterB._vert(x + 0.94, hw, y + 0.94, col(0xffffff));
    waterB.idx.push(n0, n0 + 2, n0 + 1, n0 + 1, n0 + 2, n0 + 3);
    for (let k = 0; k < 4; k++) flowAttr.push(0, 0, 0);
  }
  function box(b, x, y0, z, w, h, d, c) {
    const x1 = x + w, y1 = y0 + h, z1 = z + d, n = b.n;
    const verts = [[x, y1, z], [x1, y1, z], [x, y1, z1], [x1, y1, z1], [x, y0, z], [x1, y0, z], [x, y0, z1], [x1, y0, z1]];
    verts.forEach(([a, bb, cz], k) => b._vert(a, bb, cz, k < 4 ? c : c.clone().multiplyScalar(0.7)));
    b.idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3, n, n + 1, n + 4, n + 1, n + 5, n + 4, n + 2, n + 6, n + 3, n + 3, n + 6, n + 7, n, n + 4, n + 2, n + 2, n + 4, n + 6, n + 1, n + 3, n + 5, n + 3, n + 7, n + 5);
  }
  const troughMesh = new THREE.Mesh(trough.bake(), vertexStandard()); troughMesh.castShadow = troughMesh.receiveShadow = true; g.add(troughMesh);
  const waterGeo = waterB.bake(); waterGeo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flowAttr, 3));
  const channelWater = new THREE.Mesh(waterGeo, waterMaterial({ channel: true })); channelWater.renderOrder = 2; g.add(channelWater);
  world.channelWater = channelWater; world.channelIndex = new Map(CHANNEL_TILES.map((t, n) => [t, n]));

  // reservoir + pond basins
  const basin = (tiles, rimH) => {
    const set = new Set(tiles), rimB = new GeoBuilder(), wB = new GeoBuilder();
    for (const t of tiles) {
      const [x, y] = xyOf(t), h = heightOf(y);
      const n0 = wB.n; wB._vert(x, h + 0.06, y, col(0xffffff)); wB._vert(x + 1, h + 0.06, y, col(0xffffff)); wB._vert(x, h + 0.06, y + 1, col(0xffffff)); wB._vert(x + 1, h + 0.06, y + 1, col(0xffffff));
      wB.idx.push(n0, n0 + 2, n0 + 1, n0 + 1, n0 + 2, n0 + 3);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dz;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && set.has(idx(nx, ny))) continue;
        const bx = dx === 1 ? x + 1 : dx === -1 ? x - 0.18 : x - 0.1, bz = dz === 1 ? y + 1 : dz === -1 ? y - 0.18 : y - 0.1;
        box(rimB, bx, h, bz, dx ? 0.18 : 1.2, rimH, dz ? 0.18 : 1.2, new THREE.Color(0.74, 0.7, 0.62));
      }
    }
    const wg = wB.bake(); wg.setAttribute('aFlow', new THREE.Float32BufferAttribute(new Array(wB.n * 3).fill(0), 3));
    const wm = new THREE.Mesh(wg, waterMaterial()); wm.renderOrder = 1;
    const rm = new THREE.Mesh(rimB.bake(), vertexStandard()); rm.castShadow = rm.receiveShadow = true;
    g.add(wm, rm);
  };
  const reservoirTiles = []; for (let i = 0; i < W * H; i++) if (KIND[i] === 'R') reservoirTiles.push(i);
  basin(reservoirTiles, 0.22); basin(POND_TILES, 0.12);

  // gates: wooden sluice with a lever that tilts according to its setting
  world.gates = new Map();
  for (const gt of GATES) {
    const grp = new THREE.Group(); grp.position.set(gt.x + 0.5, heightOf(gt.y), gt.y + 0.5);
    const post = (px) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.1), standard(0x7a5230)); m.position.set(px, 0.21, 0); m.castShadow = true; grp.add(m); };
    post(-0.42); post(0.42);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.06), standard(0xa77a46)); door.position.set(0, 0.17, 0); door.castShadow = true; grp.add(door);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 10), standard(0xc8a050)); wheel.position.set(0, 0.52, 0); grp.add(wheel);
    // sluices on N-S channel run across x; on E-W channel run across z
    const ew = isChannelKind(KIND[idx(gt.x - 1, gt.y)]) || isChannelKind(KIND[idx(gt.x + 1, gt.y)]);
    grp.rotation.y = ew ? Math.PI / 2 : 0;
    g.add(grp); world.gates.set(gt.id, { grp, door, wheel });
  }
  // waterfalls where the trunk drops between terraces
  for (const [x, y, h0, h1] of [[14, 6, 3, 2], [14, 12, 2, 1]]) {
    const wf = new THREE.Mesh(new THREE.PlaneGeometry(0.8, h0 - h1), waterMaterial({ channel: true }));
    wf.geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(new Array(4 * 3).fill(0).map((v, i) => (i % 3 === 1 ? 1 : 0)), 3));
    wf.position.set(x + 0.5, (h0 + h1) / 2, y - 0.02); g.add(wf);
  }

  buildStructures(world, g, rnd, box);
  buildTrees(world, g, rnd);
  buildGrass(world, g, rnd);
  world.applySeason = (season, blend = 1) => applySeason(world, scene, season);
  return world;
}

function tuftGeometry() {
  const b = new GeoBuilder();
  for (let i = 0; i < 5; i++) b.leaf(V(0, 0, 0), i * 1.26, 0.95, 0.2, 0.03, 0.55, col(0x6b6a34), col(0xb5a65a));
  return b.bake();
}

// ---------- structures
function buildStructures(world, g, rnd, box) {
  const wood = standard(0x9a6e42), plaster = standard(0xf0e2c4), roofMat = standard(0xc0563a), stoneM = standard(0xaaa296), darkWood = standard(0x5e4026);
  // cottage (tiles x2-6, y1-3), terrace 0
  const h0 = 3, cot = new THREE.Group(); cot.position.set(2, h0, 1);
  const body = new THREE.Mesh(new THREE.BoxGeometry(5, 1.7, 3), plaster); body.position.set(2.5, 0.85, 1.5); cot.add(body);
  const beams = new THREE.Mesh(new THREE.BoxGeometry(5.06, 0.1, 3.06), darkWood); beams.position.set(2.5, 1.65, 1.5); cot.add(beams);
  for (const x of [0.05, 1.6, 3.4, 4.95]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.7, 3.06), darkWood); p.position.set(x, 0.85, 1.5); cot.add(p); }
  const roof = new THREE.Mesh(roofGeo(5.6, 3.6, 1.5), roofMat); roof.position.set(2.5, 1.65, 1.5); cot.add(roof);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, 0.4), stoneM); chim.position.set(4.0, 2.55, 1.0); cot.add(chim);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.05, 0.08), standard(0x6a3d2a)); door.position.set(2.2, 0.52, 3.04); cot.add(door);
  for (const x of [0.9, 3.5]) { const win = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.06), standard(0x9ad0e8, { roughness: 0.2, emissive: 0x335566, emissiveIntensity: 0.25 })); win.position.set(x, 0.95, 3.04); cot.add(win); const sh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 0.2), wood); sh.position.set(x, 0.62, 3.1); cot.add(sh); }
  cot.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  g.add(cot);
  // greenhouse (x19-25,y15-17) terrace 2 h=1: glass + iron frame
  const gh = new THREE.Group(); gh.position.set(19, 1, 15);
  const glass = new THREE.MeshStandardMaterial({ color: 0xcfeaf0, transparent: true, opacity: 0.22, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const gw = 7, gd = 3, gwall = 1.1, gr = 0.75;
  const shell = new THREE.Mesh(new THREE.BoxGeometry(gw, gwall, gd), glass); shell.position.set(gw / 2, gwall / 2, gd / 2); gh.add(shell);
  const roofG = new THREE.Mesh(roofGeo(gw + 0.1, gd + 0.1, gr), glass); roofG.position.set(gw / 2, gwall, gd / 2); gh.add(roofG);
  const frameMat = standard(0xe8ece8, { roughness: 0.5 });
  const bar = (x0, y0, z0, x1, y1, z1) => { const a = V(x0, y0, z0), b = V(x1, y1, z1), len = a.distanceTo(b); const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, len, 0.05), frameMat); m.position.copy(a.clone().add(b).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); gh.add(m); };
  for (let i = 0; i <= 7; i++) { bar(i, 0, 0, i, gwall, 0); bar(i, 0, gd, i, gwall, gd); bar(i, gwall, 0, i, gwall + gr, gd / 2); bar(i, gwall, gd, i, gwall + gr, gd / 2); }
  for (const z of [0, gd]) bar(0, gwall, z, gw, gwall, z); bar(0, gwall + gr, gd / 2, gw, gwall + gr, gd / 2);
  for (const x of [0, gw]) for (const z of [0, gd]) bar(x, 0, z, x, gwall, z);
  gh.traverse((o) => { if (o.isMesh && o.material !== glass) o.castShadow = true; });
  g.add(gh); world.greenhouse = { group: gh, glass };
  // market stalls (x23-27, y19-20) terrace 3 h=0
  const stripe = [0xd5483a, 0xf4e8c8];
  for (let s = 0; s < 2; s++) {
    const st = new THREE.Group(); st.position.set(23.3 + s * 2.4, 0, 19.4);
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.8), wood); table.position.set(0.9, 0.25, 0.4); st.add(table);
    for (const [x, z] of [[0, 0], [1.8, 0], [0, 0.8], [1.8, 0.8]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.5, 0.07), darkWood); p.position.set(x, 0.75, z); st.add(p); }
    for (let k = 0; k < 8; k++) { const aw = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.05, 1.05), standard(stripe[(k + s) % 2])); aw.position.set(0.112 + k * 0.225, 1.5 - 0.04 * 0, 0.4); aw.rotation.x = -0.28; st.add(aw); }
    // crates of goods
    for (let k = 0; k < 3; k++) { const cr = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.3), standard([0xd8452a, 0xf0b028, 0x78b040][(k + s) % 3])); cr.position.set(0.4 + k * 0.5, 0.58, 0.4); st.add(cr); }
    st.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.add(st);
  }
  // bunting across the festival ground
  const flags = new GeoBuilder(); const fcol = [0xd5483a, 0xf0b028, 0x4a9a5a, 0x4a8ad0, 0xe86aa0];
  const rope = curve([V(20, 1.9, 19.2), V(21.5, 1.6, 19.2), V(23, 1.9, 19.2)], 9);
  flags.tube(rope, 0.01, 0.01, col(0x4a3a2a), col(0x4a3a2a), 3);
  rope.forEach((pt, i) => { if (i % 1 === 0 && i < rope.length - 1) flags.leaf(pt.clone().add(V(0, -0.02, 0)), Math.PI / 2, -1.2, 0.2, 0.08, 0, col(fcol[i % 5]), col(fcol[i % 5])); });
  const bunting = new THREE.Mesh(flags.bake(), vegMaterial({ strength: 0.4 })); g.add(bunting);
  // bridges over channels: planks + rails (placed where bridge tiles are)
  for (let i = 0; i < W * H; i++) {
    if (KIND[i] !== 'B') continue;
    const [x, y] = xyOf(i), h = heightOf(y);
    const nsChan = isChannelKind(KIND[idx(x, y - 1)]) || isChannelKind(KIND[idx(x, y + 1)]);
    const br = new THREE.Group(); br.position.set(x + 0.5, h, y + 0.5); br.rotation.y = nsChan ? Math.PI / 2 : 0;
    for (let k = 0; k < 7; k++) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 1.0), standard(k % 2 ? 0xb8864e : 0xa6773f)); pl.position.set(-0.4 + k * 0.133, 0.17 - Math.sin((k / 6) * Math.PI) * -0.06, 0); br.add(pl); pl.castShadow = true; }
    for (const z of [-0.46, 0.46]) { const r = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.05), darkWood); r.position.set(0, 0.42, z); br.add(r); for (const x2 of [-0.45, 0.45]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), darkWood); p.position.set(x2, 0.21, z); br.add(p); } }
    g.add(br);
  }
  // trellis frames over 'k' beds: posts + top rail + vertical strings
  const ks = []; for (let i = 0; i < W * H; i++) if (KIND[i] === 'k') ks.push(i);
  for (const i of ks) {
    const [x, y] = xyOf(i), h = heightOf(y);
    for (const dx of [0.08, 0.92]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.4, 0.06), darkWood); p.position.set(x + dx, h + 0.7, y + 0.12); p.castShadow = true; g.add(p); }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.05), darkWood); rail.position.set(x + 0.5, h + 1.4, y + 0.12); g.add(rail);
    for (let k = 1; k < 4; k++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.4, 3), standard(0xe6dcc0)); st.position.set(x + k * 0.25, h + 0.7, y + 0.12); g.add(st); }
  }
  // orchard fence and wooden signs
  const fenceB = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.45, 0.06), standard(0x8a6038), 40);
  let fc = 0; for (let x = 20; x <= 28 && fc < 40; x++) { fenceB.setMatrixAt(fc++, new THREE.Matrix4().makeTranslation(x + 0.5, 3.22, 1.98)); }
  fenceB.count = fc; g.add(fenceB);
}

function roofGeo(w, d, hgt) {
  const hw = w / 2, hd = d / 2, sh = new THREE.Shape();
  const geo = new THREE.BufferGeometry();
  const v = [-hw, 0, -hd, hw, 0, -hd, hw, 0, hd, -hw, 0, hd, -hw, hgt, 0, hw, hgt, 0];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setIndex([0, 4, 1, 1, 4, 5, 3, 2, 5, 3, 5, 4, 3, 4, 0, 1, 5, 2]);
  geo.computeVertexNormals(); return geo;
}

// ---------- trees: trunk + clumped canopy with neutral vertex colours so the season tint lives in the material colour
function buildTrees(world, g, rnd) {
  const trunkB = new GeoBuilder(), leafB = new GeoBuilder();
  const place = (x, y, scale) => {
    const h = heightOf(y), base = V(x + 0.5, h, y + 0.5), H = (2.0 + rnd() * 1.1) * scale;
    const lean = (rnd() - 0.5) * 0.3;
    const pts = curve([base, base.clone().add(V(lean * 0.3, H * 0.4, 0)), base.clone().add(V(lean, H * 0.75, 0.05)), base.clone().add(V(lean * 1.2, H, 0))], 6);
    trunkB.tube(pts, 0.17 * scale, 0.07 * scale, col(0x6a4a2e), col(0x5a3d26), 6);
    for (let k = 0; k < 4; k++) {
      const a = k * TAU / 4 + rnd(), f = 0.62 + 0.25 * rnd(), p0 = pts[Math.round(f * 5)];
      const end = p0.clone().add(V(Math.cos(a) * 0.7 * scale, 0.35 * scale, Math.sin(a) * 0.7 * scale));
      trunkB.tube(curve([p0, p0.clone().lerp(end, 0.5).add(V(0, 0.1, 0)), end], 4), 0.06 * scale, 0.025 * scale, col(0x654630), col(0x654630), 5);
      for (let c = 0; c < 2; c++) {
        const o = end.clone().add(V((rnd() - 0.5) * 0.5, 0.2 + rnd() * 0.3, (rnd() - 0.5) * 0.5) .multiplyScalar(scale)), r = (0.7 + rnd() * 0.35) * scale;
        leafB.ball(o, r, r * 0.78, r, col(0xffffff), col(0xb0b0b0), { w: 9, h: 6, bump: 0.2, bumpSeed: k + c * 5 + x });
      }
    }
    const top = pts[5];
    leafB.ball(top.clone().add(V(0, 0.4 * scale, 0)), 0.95 * scale, 0.75 * scale, 0.95 * scale, col(0xffffff), col(0xb8b8b8), { w: 10, h: 7, bump: 0.2, bumpSeed: x * 3 });
  };
  for (let i = 0; i < W * H; i++) if (KIND[i] === 'T') { const [x, y] = xyOf(i); place(x, y, 0.95 + rnd() * 0.3); }
  const trunk = new THREE.Mesh(trunkB.bake(), vertexStandard()); trunk.castShadow = true; g.add(trunk);
  const canopy = new THREE.Mesh(leafB.bake(), world.canopyMat); canopy.castShadow = canopy.receiveShadow = true; g.add(canopy);
  world.canopy = canopy;
}

// ---------- grass tufts, scattered flowers and stones on open grass tiles
function buildGrass(world, g, rnd) {
  const open = [];
  for (let i = 0; i < W * H; i++) { const k = KIND[i]; if (k === '.' || k === 'T') open.push(i); }
  const blade = new GeoBuilder();
  for (let i = 0; i < 3; i++) blade.leaf(V(0, 0, 0), i * 2.1, 1.35, 0.26, 0.035, 0.45, col(0x5a9a3a), col(0xb4e070), { seg: 3, fold: 0.1 });
  const N = open.length * 22;
  const mat = vegMaterial({ instanced: true, strength: 1 });
  const mesh = new THREE.InstancedMesh(blade.bake(), mat, N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  const base = []; let n = 0;
  for (const i of open) {
    const [x, y] = xyOf(i), h = heightOf(y);
    for (let k = 0; k < 22; k++) {
      p.set(x + rnd(), h, y + rnd());
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * TAU);
      const sc = 0.6 + rnd() * 0.9; s.set(sc, sc * (0.7 + rnd() * 0.7), sc);
      m.compose(p, q, s); mesh.setMatrixAt(n, m);
      base.push(0.85 + rnd() * 0.3); mesh.setColorAt(n, c.setRGB(1, 1, 1)); n++;
    }
  }
  mesh.count = n; mesh.receiveShadow = false; g.add(mesh);
  world.grass = { mesh, base };
  // wildflowers
  const fl = new GeoBuilder();
  fl.tube([V(0, 0, 0), V(0, 0.16, 0)], 0.005, 0.004, col(0x5a8a3a), col(0x6aaa3a), 3);
  for (let k = 0; k < 5; k++) fl.petal(V(0, 0.16, 0), k * TAU / 5, 0.5, 0.045, 0.02, 0.3, col(0xffffff), col(0xffffff));
  fl.ball(V(0, 0.17, 0), 0.015, 0.012, 0.015, col(0xf2c230), col(0xd8a21a), { w: 4, h: 3 });
  const flMesh = new THREE.InstancedMesh(fl.bake(), vegMaterial({ instanced: true }), 90);
  const pal = [0xffffff, 0xf7e04a, 0xf49ac0, 0xb88af0, 0xff8a5a];
  for (let k = 0; k < 90; k++) {
    const i = open[Math.floor(rnd() * open.length)], [x, y] = xyOf(i);
    p.set(x + rnd(), heightOf(y), y + rnd()); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * TAU); const sc = 0.8 + rnd() * 0.8; s.set(sc, sc, sc);
    flMesh.setMatrixAt(k, m.compose(p, q, s)); flMesh.setColorAt(k, c.setHex(pal[k % pal.length]));
  }
  g.add(flMesh);
  // small rocks
  const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 0), standard(0x9a948a), 40);
  for (let k = 0; k < 40; k++) { const i = open[Math.floor(rnd() * open.length)], [x, y] = xyOf(i); p.set(x + rnd(), heightOf(y) + 0.04, y + rnd()); q.setFromEuler(new THREE.Euler(rnd(), rnd() * 6, rnd())); const sc = 0.5 + rnd() * 0.9; s.set(sc * 1.3, sc * 0.7, sc); rocks.setMatrixAt(k, m.compose(p, q, s)); }
  rocks.castShadow = true; g.add(rocks);
}

// ---------- seasonal look
const _c = new THREE.Color();
function applySeason(world, scene, season) {
  const look = SEASON_LOOK[season];
  world.look = look; world.season = season;
  scene.background = null; // the sky is a CSS gradient behind the transparent canvas (see paintSky)
  paintSky(look.sky);
  scene.fog = new THREE.Fog(look.sky, 70, 130);
  world.grassMat.color.setHex(look.grass);
  world.canopyMat.color.setHex(look.leaf);
  world.canopyMat.emissive.setHex(0x000000);
  if (world.grass) { const gm = world.grass.mesh; gm.material.color.setHex(season === 3 ? 0xdde8e8 : 0xffffff); const c = new THREE.Color(); for (let i = 0; i < gm.count; i++) gm.setColorAt(i, c.setHex(season === 3 ? 0xe9f0f2 : season === 2 ? 0xd8b050 : season === 1 ? 0xb6c850 : 0xa0d860).multiplyScalar(world.grass.base[i])); gm.instanceColor.needsUpdate = true; }
  return look;
}

// Sky: the season's haze colour at the horizon, deepening and warming toward the zenith.
function paintSky(hex) {
  const base = new THREE.Color(hex), top = base.clone().lerp(new THREE.Color(0x4f8fc8), 0.55), glow = base.clone().lerp(new THREE.Color(0xfff4d6), 0.5);
  document.body.style.background = `linear-gradient(180deg, #${top.getHexString()} 0%, #${base.getHexString()} 55%, #${glow.getHexString()} 100%)`;
}

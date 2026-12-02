// Mirrors authoritative plants and tiles into meshes. It reads state and never writes it:
// plant geometry follows progress/health/pests, soil colour follows moisture, tufts follow weeds, mulch and nets follow tiles.

import * as THREE from 'three';
import { SPECIES, ROOT } from '../sim/species.js';
import { produce } from '../ui/itemIcons.js';
import { PLOT_TILES, xyOf, heightOf } from '../sim/layout.js';
import { plantGeometry, wiltLevel, EMISSIVE } from './plants.js';
import { vegMaterial } from './materials.js';
import { hash01, clamp } from '../sim/rng.js';

// Colour(r,g,b) is linear: the palette is given as sRGB hex so soil is the warm brown it looks like on screen
const DRY = new THREE.Color(0x8a5a38), WET = new THREE.Color(0x3b271c), WEEDY = new THREE.Color(0x6b6f36);
const OVER_DRY = new THREE.Color(0xf08a30), OVER_OK = new THREE.Color(0x4fd070), OVER_WET = new THREE.Color(0x2a6ae0);
// Visual size per species (not tied to the tile footprint: a bush may spill over its bed edge; navigation and picking use tiles)
const VIS = { tomato: 1.25, strawberry: 1.3, pumpkin: 1.25, sunflower: 1.1, lavender: 1.2, rose: 1.2, carrot: 1.25, radish: 1.25, lettuce: 1.25, cabbage: 1.15, tulip: 1.2, pea: 1.1, fern: 1.2 };
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

export function buildPlantView(world) {
  const group = new THREE.Group(); world.group.add(group);
  const mats = new Map();
  const matFor = (id) => { const e = EMISSIVE[id] ?? 0; if (!mats.has(e)) mats.set(e, vegMaterial({ emissive: e })); return mats.get(e); };
  const meshes = new Map(); // tile -> { mesh, key, born }
  // net: four poles and a translucent veil
  const netGeo = new THREE.BoxGeometry(0.92, 0.5, 0.92);
  const netMesh = new THREE.InstancedMesh(netGeo, new THREE.MeshStandardMaterial({ color: 0xf4f4ee, transparent: true, opacity: 0.28, roughness: 1, depthWrite: false }), PLOT_TILES.length);
  netMesh.count = 0; netMesh.renderOrder = 3; group.add(netMesh);
  // "ripe" markers: the real produce icon bobbing over every plant that is ready to pick (reads the plant's progress, changes nothing)
  const ripeTex = new Map(), ripe = new Map();
  const texFor = (id) => { if (!ripeTex.has(id)) { const t = new THREE.TextureLoader().load(produce(id)); t.colorSpace = THREE.SRGBColorSpace; ripeTex.set(id, t); } return ripeTex.get(id); };
  const view = { group, meshes, netMesh, overlay: false, flash: new Map() };

  view.sync = (state, time, dt) => {
    // plants
    const seen = new Set();
    for (const k of Object.keys(state.plants)) {
      const i = Number(k), pl = state.plants[i], sp = SPECIES[pl.sp];
      seen.add(i);
      const wilt = wiltLevel(pl.health), pests = pl.pests > 0.15;
      const [x, y] = xyOf(i);
      const key = pl.sp + '|' + pl.p.toFixed(3) + '|' + wilt + '|' + pests + '|' + (pl.p >= 1 ? 1 : 0);
      let e = meshes.get(i);
      if (!e) { const mesh = new THREE.Mesh(new THREE.BufferGeometry(), matFor(pl.sp)); mesh.castShadow = true; mesh.receiveShadow = false; group.add(mesh); e = { mesh, key: '', born: time, tile: i }; meshes.set(i, e); }
      if (e.key !== key) {
        e.mesh.geometry = plantGeometry(pl.sp, pl.p, wilt, Math.floor(hash01(i, 5) * 3), pests);
        e.mesh.material = matFor(pl.sp);
        e.key = key; e.grow = e.grow === undefined ? 0 : 0.8;
      }
      const jitter = 0.94 + hash01(i, 9) * 0.12, y0 = heightOf(y) + 0.12, flash = view.flash.get(i) ?? 0;
      const pop = e.grow !== undefined ? 1 - 0.1 * clamp(e.grow, 0, 1) : 1;
      e.grow = Math.max(0, (e.grow ?? 0) - dt * 1.6);
      e.mesh.position.set(x + 0.5, y0, y + 0.5);
      e.mesh.rotation.y = hash01(i, 3) * 6.28;
      const born = clamp((time - e.born) * 2.2, 0, 1);
      e.mesh.scale.setScalar((VIS[pl.sp] ?? 1.3) * jitter * pop * (0.4 + 0.6 * born) * (1 + flash * 0.1));
      if (flash > 0) view.flash.set(i, Math.max(0, flash - dt * 3));
    }
    for (const [i, sprite] of ripe) if (!state.plants[i] || state.plants[i].p < 1) { group.remove(sprite); sprite.material.dispose(); ripe.delete(i); }
    for (const k of Object.keys(state.plants)) {
      const i = Number(k), pl = state.plants[i];
      if (pl.p < 1 || SPECIES[pl.sp].kind === 'tree') continue;
      let sprite = ripe.get(i);
      if (!sprite) { sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texFor(pl.sp), depthTest: false, transparent: true })); sprite.renderOrder = 6; group.add(sprite); ripe.set(i, sprite); }
      const [x, y] = xyOf(i);
      sprite.scale.setScalar(0.62); sprite.position.set(x + 0.5, heightOf(y) + 1.15 + Math.sin(time * 3 + i) * 0.06, y + 0.5);
    }
    for (const [i, e] of meshes) if (!seen.has(i)) { group.remove(e.mesh); meshes.delete(i); }
    // soil, tufts, mulch, nets
    let tuft = 0, mulch = 0, nets = 0;
    const tm = world.tuft.matrixWorld;
    PLOT_TILES.forEach((tile, n) => {
      const t = state.tiles[tile], [x, y] = xyOf(tile), h = heightOf(y);
      const moist = clamp(t.m, 0, 1);
      if (view.overlay) {
        // colour = condition for the crop in this bed: orange below its ideal band, green inside it, blue above it (empty beds: by moisture)
        const sp = state.plants[tile] && SPECIES[state.plants[tile].sp], lo = sp ? sp.moist[1] : 0.3, hi = sp ? sp.moist[2] : 0.6;
        if (moist < lo) c.copy(OVER_DRY).lerp(OVER_OK, clamp(moist / lo, 0, 1) ** 2); else if (moist <= hi) c.copy(OVER_OK); else c.copy(OVER_OK).lerp(OVER_WET, clamp((moist - hi) / 0.2, 0, 1));
        if (!sp) c.lerp(DRY, 0.55);
      }
      else { c.copy(DRY).lerp(WET, clamp(moist * 1.15, 0, 1)); if (!t.prep) c.lerp(WEEDY, 0.38); if (t.n > 0.6) c.multiplyScalar(0.92); }
      world.soil.setColorAt(n, c);
      if (t.weeds > 0.45 && tuft + 3 < PLOT_TILES.length * 4) {
        const cnt = 1 + Math.floor(t.weeds * 1.6);
        for (let k = 0; k < cnt; k++) {
          p.set(x + 0.18 + hash01(tile, k, 1) * 0.64, h + 0.1, y + 0.18 + hash01(tile, k, 2) * 0.64);
          q.setFromAxisAngle(UP, hash01(tile, k, 3) * 6.28); const sc = 0.55 + t.weeds * 0.55; s.set(sc, sc, sc);
          world.tuft.setMatrixAt(tuft++, m4.compose(p, q, s));
        }
      }
      if (t.mulch > 0) { world.mulchMesh.setMatrixAt(mulch++, m4.makeTranslation(x + 0.5, h + 0.13, y + 0.5)); }
      if (t.net) netMesh.setMatrixAt(nets++, m4.makeTranslation(x + 0.5, h + 0.3, y + 0.5));
    });
    world.tuft.count = tuft; world.tuft.instanceMatrix.needsUpdate = true;
    world.mulchMesh.count = mulch; world.mulchMesh.instanceMatrix.needsUpdate = true;
    netMesh.count = nets; netMesh.instanceMatrix.needsUpdate = true;
    world.soil.instanceColor.needsUpdate = true;
  };
  return view;
}

// Botanical portraits: renders the game's own plant geometry (the same meshes growing in the beds) into small images.
// Used for the seed bar, the harvest basket and the Living Herbarium plates, so every picture is real plant art at a real growth stage.

import * as THREE from 'three';
import { plantGeometry, EMISSIVE } from './plants.js';
import { vegMaterial } from './materials.js';

const SIZE = 176;

export function createPortraits(renderer) {
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  scene.add(new THREE.HemisphereLight(0xfff6e0, 0x9a8a60, 1.7));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.4); sun.position.set(2, 4, 3); scene.add(sun);
  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const buf = new Uint8Array(SIZE * SIZE * 4);
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(SIZE, SIZE);
  const mats = new Map(), cache = new Map();
  const mat = (id) => { const e = EMISSIVE[id] ?? 0; if (!mats.has(e)) mats.set(e, vegMaterial({ emissive: e })); return mats.get(e); };

  // Returns a PNG data URL of species `id` at growth progress p (0..1) with the given wilt level.
  function portrait(id, p = 1, wilt = 0, pad = 1.12) {
    const key = `${id}|${p.toFixed(2)}|${wilt}`;
    if (cache.has(key)) return cache.get(key);
    const geo = plantGeometry(id, p, wilt, 0, false);
    geo.computeBoundingBox();
    const b = geo.boundingBox, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    const mesh = new THREE.Mesh(geo, mat(id)); scene.add(mesh);
    const half = Math.max(s.y, s.x, s.z, 0.25) * 0.5 * pad;
    cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.updateProjectionMatrix();
    const dir = new THREE.Vector3(0.55, 0.45, 1).normalize();
    cam.position.copy(c).addScaledVector(dir, 12); cam.lookAt(c);
    const prevRT = renderer.getRenderTarget(), prevColor = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, SIZE, SIZE, buf);
    renderer.setRenderTarget(prevRT); renderer.setClearColor(prevColor, prevAlpha);
    scene.remove(mesh); geo.dispose();
    for (let y = 0; y < SIZE; y++) img.data.set(buf.subarray((SIZE - 1 - y) * SIZE * 4, (SIZE - y) * SIZE * 4), y * SIZE * 4);
    ctx.putImageData(img, 0, 0);
    const url = cv.toDataURL('image/png');
    cache.set(key, url);
    return url;
  }
  return { portrait };
}

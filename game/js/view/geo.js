// Procedural botanical geometry. A GeoBuilder accumulates swept tubes, curved leaves and ellipsoids with vertex colours,
// then bakes them into one BufferGeometry, so each plant is a single draw call. Roots sit at the local origin.

import * as THREE from 'three';

const _c = new THREE.Color(), TAUL = Math.PI * 2;
export const col = (hex) => new THREE.Color(hex);

export class GeoBuilder {
  constructor() { this.pos = []; this.nor = []; this.rgb = []; this.idx = []; this.n = 0; this.ox = 0; this.oz = 0; this.k = 1; }

  // Subsequent geometry is scaled by k and shifted to (ox, oz): lets one mesh hold a small clump of plants.
  place(ox, oz, k) { this.ox = ox; this.oz = oz; this.k = k; return this; }

  _vert(x, y, z, c) { this.pos.push(x * this.k + this.ox, y * this.k, z * this.k + this.oz); this.rgb.push(c.r, c.g, c.b); return this.n++; }

  // Swept tube along a polyline of THREE.Vector3 with radius easing r0 -> r1 and colour c0 -> c1.
  tube(points, r0, r1, c0, c1 = c0, seg = 5) {
    const m = points.length;
    if (m < 2) return this;
    const base = this.n;
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
    let prevN = null;
    for (let i = 0; i < m; i++) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(m - 1, i + 1)];
      T.subVectors(b, a).normalize();
      if (!prevN) { prevN = Math.abs(T.y) < 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); }
      B.crossVectors(T, prevN).normalize();
      N.crossVectors(B, T).normalize();
      prevN = N.clone();
      const f = i / (m - 1), r = r0 + (r1 - r0) * f;
      _c.copy(c0).lerp(c1, f);
      for (let s = 0; s < seg; s++) {
        const th = (s / seg) * Math.PI * 2, cs = Math.cos(th) * r, sn = Math.sin(th) * r;
        this._vert(points[i].x + N.x * cs + B.x * sn, points[i].y + N.y * cs + B.y * sn, points[i].z + N.z * cs + B.z * sn, _c);
      }
    }
    for (let i = 0; i < m - 1; i++) for (let s = 0; s < seg; s++) {
      const a = base + i * seg + s, b = base + i * seg + ((s + 1) % seg), c = a + seg, d = b + seg;
      this.idx.push(a, c, b, b, c, d);
    }
    return this;
  }

  // A curved leaf blade from origin o. yaw about Y, pitch up from horizontal, droop bends the tip downward,
  // wave ripples the margin, fold creases it along the midrib. `shape` picks the outline: oval (default), round,
  // lance (narrow, long), lobed (pumpkin/oak) or serrate (toothed edge); `lobes` counts the lobes or teeth.
  // Five points across the blade, the rim darker and the midrib lighter, so a leaf reads as a leaf and not a spike.
  leaf(o, yaw, pitch, len, wid, droop, cBase, cTip, { wave = 0, fold = 0.2, pointy = 1, seg = 6, shape = 'oval', lobes = 5 } = {}) {
    const base = this.n;
    const dir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const side = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
    const rows = seg + 1, mid = new THREE.Vector3().copy(o);
    for (let i = 0; i < rows; i++) {
      const f = i / seg;
      if (i > 0) {
        const a2 = pitch - droop * f * f * 1.6;
        mid.addScaledVector(dir, Math.cos(a2) * len / seg);
        mid.y += Math.sin(a2) * len / seg;
      }
      let w;
      if (shape === 'round') w = Math.sin(Math.PI * Math.pow(f, 0.5)) ;
      else if (shape === 'lance') w = Math.sin(Math.PI * Math.pow(f, 0.85)) * (1 - 0.3 * f);
      else w = Math.sin(Math.PI * Math.pow(f, 0.7 / pointy + 0.1));
      if (shape === 'lobed') w *= 0.72 + 0.28 * Math.cos(f * TAUL * lobes * 0.5);
      w = w * wid * (f < 0.05 ? f / 0.05 : 1) + 0.002;
      _c.copy(cBase).lerp(cTip, f);
      for (let j = -2; j <= 2; j++) {
        const t = j / 2, off = t * w;
        let rim = 1;
        if (shape === 'serrate' && j !== 0) rim = 1 + 0.18 * (Math.sin(f * TAUL * lobes) > 0 ? 1 : -1) * Math.abs(t);
        const lift = fold * Math.abs(off) * 0.9 + (j !== 0 ? Math.sin(f * 11 + j) * wave * Math.abs(off) * 0.5 : 0);
        const p = mid.clone().addScaledVector(side, off * rim);
        p.y += lift;
        const shade = j === 0 ? 1.1 : Math.abs(j) === 2 ? 0.8 : 0.95;
        this._vert(p.x, p.y, p.z, _c.clone().multiplyScalar(shade));
      }
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < 4; j++) {
      const a = base + i * 5 + j, b = a + 5;
      this.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    return this;
  }

  // Ellipsoid with a top/bottom colour gradient; `ribs` makes pumpkin-style vertical grooves, `bump` adds lumps.
  ball(c, rx, ry, rz, cTop, cBot = cTop, { w = 8, h = 6, ribs = 0, ribDepth = 0.08, bump = 0, bumpSeed = 1, cut = 0 } = {}) {
    const base = this.n;
    for (let j = 0; j <= h; j++) {
      const v = j / h, phi = v * Math.PI;
      for (let i = 0; i <= w; i++) {
        const th = (i / w) * Math.PI * 2;
        let k = 1 + (ribs ? Math.cos(th * ribs) * ribDepth : 0) + (bump ? Math.sin(th * 3.1 + bumpSeed + v * 7) * Math.sin(v * 9 + bumpSeed) * bump : 0);
        const x = Math.sin(phi) * Math.cos(th) * rx * k, y = -Math.cos(phi) * ry, z = Math.sin(phi) * Math.sin(th) * rz * k;
        _c.copy(cBot).lerp(cTop, v);
        this._vert(c.x + x, c.y + y, c.z + z, _c);
      }
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const a = base + j * (w + 1) + i, b = a + 1, c2 = a + w + 1, d = c2 + 1;
      this.idx.push(a, b, c2, b, d, c2);
    }
    return this;
  }

  // A cupped petal for flowers: like a leaf but short, wide and curved inward.
  petal(o, yaw, pitch, len, wid, cup, cBase, cTip) {
    return this.leaf(o, yaw, pitch, len, wid, -cup, cBase, cTip, { fold: 0.5, pointy: 0.7, seg: 3 });
  }

  bake() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// A smooth curve through control points, resampled to n points.
export function curve(points, n = 6) {
  const c = new THREE.CatmullRomCurve3(points);
  return c.getPoints(n - 1);
}

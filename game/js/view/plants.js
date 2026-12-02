// One morphology builder per species. Geometry is a pure function of (species, growth progress, wilt level, variant),
// quantised and cached, so a garden of hundreds of plants shares a few dozen baked meshes.
// Leaves, branches, buds, petals and fruit appear and grow according to actual progress p.

import * as THREE from 'three';
import { GeoBuilder, V, col, curve } from './geo.js';
import { SPECIES, stageOf } from '../sim/species.js';
import { mulberry32, clamp, lerp } from '../sim/rng.js';

const PI = Math.PI, TAU = Math.PI * 2;
const ramp = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
const WILT_YELLOW = col(0xc9b64a), WILT_BROWN = col(0x8a6a3a);

// Leaf colours shift toward yellow and brown as the plant struggles.
function tint(c, wilt) {
  if (wilt <= 0) return c;
  return c.clone().lerp(wilt === 1 ? WILT_YELLOW : WILT_BROWN, wilt === 1 ? 0.45 : 0.7);
}

class Ctx {
  constructor(id, p, wilt, variant, pests) {
    this.b = new GeoBuilder();
    this.id = id; this.p = p; this.wilt = wilt; this.v = variant; this.pests = pests;
    this.r = mulberry32(1000 + variant * 7919 + id.length * 131);
    this.sp = SPECIES[id];
    this.st = stageOf(this.sp, p);
    this.droop = wilt === 0 ? 0 : wilt === 1 ? 0.35 : 0.9;
    const bl = this.sp.bloom;
    this.bloomT = bl ? ramp(p, bl[0] - 0.1, bl[0] + 0.12) : 0;
    this.openT = bl ? ramp(p, bl[0], bl[0] + 0.15) : 0;
    this.fruitT = bl ? ramp(p, bl[1] - 0.05, 1) : ramp(p, 0.4, 1);
    this.petalFade = bl && bl[1] < 1 ? 1 - ramp(p, bl[1] - 0.05, bl[1] + 0.05) : 1;
  }
  rnd(a = 0, b = 1) { return a + (b - a) * this.r(); }
  c(hex) { return tint(col(hex), this.wilt); }
  // Rosette of leaves around the origin; used by many species.
  rosette({ n, len, wid, pitch, droop = 0.5, base, tip, wave = 0, y0 = 0.01, spread = 0, fold = 0.2, shape = 'oval' }) {
    const b = this.b, cb = this.c(base), ct = this.c(tip);
    for (let i = 0; i < n; i++) {
      const yaw = (i / n) * TAU + this.rnd(-0.25, 0.25) + this.v * 0.9;
      const k = 0.85 + 0.3 * this.r();
      b.leaf(V(Math.cos(yaw) * spread, y0, Math.sin(yaw) * spread), yaw, pitch + this.rnd(-0.12, 0.12), len * k, wid * k, droop + this.droop, cb, ct, { wave, fold, shape });
    }
  }
  // Two seed leaves for the sprout stage.
  cotyledons(hex = 0x7fcf5a, size = 0.07) {
    const b = this.b, cb = this.c(hex), ct = this.c(hex).lerp(col(0xc4ee8a), 0.4);
    for (let i = 0; i < 2; i++) b.leaf(V(0, 0.05 * this.st.t, 0), i * PI + this.v, 0.5, size * (0.6 + 0.8 * this.st.t), size * 0.45, 0.3 + this.droop, cb, ct);
    b.tube([V(0, 0, 0), V(0, 0.05 + 0.05 * this.st.t, 0)], 0.008, 0.006, this.c(0x78b84a));
  }
  seedMound() {
    this.b.ball(V(0, 0.01, 0), 0.07, 0.035, 0.07, col(0x5a4128), col(0x3a281a), { w: 6, h: 3 });
  }
  aphids(cx, cy, cz, spread) {
    if (!this.pests) return;
    for (let i = 0; i < 9; i++) {
      const a = this.r() * TAU, d = this.r() * spread;
      this.b.ball(V(cx + Math.cos(a) * d, cy + this.r() * spread, cz + Math.sin(a) * d), 0.022, 0.018, 0.022, col(0x1d2a14), col(0x3a5a22), { w: 4, h: 3 });
    }
  }
}

const BUILDERS = {
  carrot(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.22) return c.cotyledons(0x82d05a);
    const g = ramp(p, 0.15, 0.85);
    c.rosette({ n: 7, len: 0.2 + 0.28 * g, wid: 0.035, pitch: 1.0, droop: 0.5, base: 0x3f8a36, tip: 0x86c85a, wave: 0.6, fold: 0.1 });
    for (let i = 0; i < 7; i++) {
      const yaw = (i / 7) * TAU + c.v;
      const pts = curve([V(0, 0.02, 0), V(Math.cos(yaw) * 0.05, 0.15 * g + 0.05, Math.sin(yaw) * 0.05), V(Math.cos(yaw) * 0.12, 0.28 * g + 0.08, Math.sin(yaw) * 0.12)], 4);
      b.tube(pts, 0.006, 0.003, c.c(0x4a8a30), c.c(0x6fb046), 4);
      for (let k = 0; k < 3; k++) b.leaf(pts[k + 1], yaw + (k % 2 ? 0.9 : -0.9), 0.7, 0.06 + 0.05 * g, 0.014, 0.3, c.c(0x4f9a3a), c.c(0x8ed062));
    }
    const root = ramp(p, 0.4, 1);
    if (root > 0) b.ball(V(0, 0.01, 0), 0.05 * root + 0.01, 0.07 * root + 0.01, 0.05 * root + 0.01, col(0xf59a2a), col(0xd96d12), { w: 7, h: 4 });
    c.aphids(0, 0.15, 0, 0.12);
  },
  radish(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x6fbf48, 0.08);
    const g = ramp(p, 0.15, 0.8);
    c.rosette({ n: 6, len: 0.2 + 0.2 * g, wid: 0.11, pitch: 0.6, droop: 0.8, base: 0x3a7a36, tip: 0x7bc04e, wave: 1.1, y0: 0.04, shape: 'round' });
    const root = ramp(p, 0.3, 1);
    b.ball(V(0, 0.05 * root + 0.03, 0), 0.06 * root + 0.01, 0.055 * root + 0.01, 0.06 * root + 0.01, col(0xe2335a), col(0xc02049), { w: 8, h: 5 });
    if (root > 0.4) b.tube([V(0, 0.0, 0), V(0, -0.02, 0)], 0.008, 0.002, col(0xf4eee4));
    c.aphids(0, 0.15, 0, 0.1);
  },
  lettuce(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x8ad45e, 0.09);
    const g = ramp(p, 0.15, 0.95);
    const layers = 3;
    for (let l = 0; l < layers; l++) {
      const f = l / layers;
      c.rosette({ n: 6 + l, len: (0.22 + 0.12 * g) * (1 - f * 0.45), wid: 0.17 * (1 - f * 0.25), pitch: 0.3 + f * 0.7, droop: 0.9 - f * 0.55, base: 0x7cc04a + (l % 2) * 0x0a1005, tip: 0xc8f08a, wave: 3.4, y0: 0.03 + f * 0.05 * g, fold: 0.5, shape: 'round' });
    }
    c.aphids(0, 0.12, 0, 0.13);
  },
  cabbage(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x5ea67a, 0.09);
    const g = ramp(p, 0.15, 0.7);
    c.rosette({ n: 6, len: 0.2 + 0.2 * g, wid: 0.22 + 0.06 * g, pitch: 0.35, droop: 0.9, base: 0x4a8a62, tip: 0x93c49a, wave: 1.6, y0: 0.03, fold: 0.4, shape: 'round' });
    c.rosette({ n: 5, len: 0.16 + 0.12 * g, wid: 0.17, pitch: 0.95, droop: 0.2, base: 0x6aa876, tip: 0xa8d4a8, wave: 0.6, y0: 0.06, fold: 0.3, shape: 'round' });
    const head = ramp(p, 0.35, 1);
    b.ball(V(0, 0.07 + 0.09 * head, 0), 0.04 + 0.12 * head, 0.04 + 0.11 * head, 0.04 + 0.12 * head, col(0xb7e0a8), col(0x85b883), { w: 9, h: 6, bump: 0.05 });
    c.aphids(0, 0.15, 0, 0.18);
  },
  tomato(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.22) return c.cotyledons(0x6cbc4a, 0.08);
    const g = ramp(p, 0.15, 0.55), H = 0.12 + 0.62 * g;
    // stake
    if (g > 0.2) b.tube([V(0.08, 0, 0.02), V(0.08, H + 0.1, 0.02)], 0.01, 0.008, col(0xb08a5a));
    const stem = curve([V(0, 0, 0), V(0.02, H * 0.4, 0.01), V(0.05, H * 0.75, -0.01), V(0.06, H, 0.0)], 7);
    b.tube(stem, 0.016, 0.008, c.c(0x4a7a2e), c.c(0x6aa83e), 5);
    const nodes = Math.round(2 + 6 * g);
    for (let i = 0; i < nodes; i++) {
      const f = (i + 1) / (nodes + 1), pt = stem[Math.min(stem.length - 1, Math.round(f * (stem.length - 1)))];
      const yaw = i * 2.4 + c.v;
      const L = (0.16 + 0.1 * Math.sin(f * PI)) * (0.5 + 0.5 * g);
      for (let k = 0; k < 3; k++) b.leaf(pt.clone().add(V(Math.cos(yaw) * k * 0.04, 0.01 * k, Math.sin(yaw) * k * 0.04)), yaw + (k - 1) * 0.5, 0.35, L * (1 - k * 0.2), 0.08, 0.7 + c.droop, c.c(0x3f7a30), c.c(0x74b248), { wave: 1.6, fold: 0.3, shape: 'serrate', lobes: 6 });
      if (c.openT > 0 && c.petalFade > 0 && i % 2 === 0 && f > 0.35) {
        const fp = pt.clone().add(V(Math.cos(yaw) * 0.1, -0.02, Math.sin(yaw) * 0.1));
        for (let k = 0; k < 5; k++) b.petal(fp, yaw + k * TAU / 5, 0.7 - 0.5 * c.openT, 0.04 * c.openT * c.petalFade + 0.005, 0.014, 0.2, col(0xf7d23a), col(0xffeb7a));
      }
      if (c.fruitT > 0 && f > 0.25 && i % 2 !== 0 || f > 0.5) {
        const ripe = ramp(c.p, 0.85, 1), r = 0.04 + 0.1 * c.fruitT; // big, clearly red clusters
        const fc = col(0x80b244).lerp(col(0xdc3a2c), ripe);
        const fpos = pt.clone().add(V(Math.cos(yaw) * 0.09, -0.07 - r * 0.5, Math.sin(yaw) * 0.09));
        b.tube([pt, pt.clone().lerp(fpos, 0.7)], 0.005, 0.004, c.c(0x4a7a2e));
        b.ball(fpos, r, r * 0.9, r, tint(fc, c.wilt), tint(fc.clone().multiplyScalar(0.82), c.wilt), { w: 8, h: 6 });
        b.ball(fpos.clone().add(V(0, r * 0.85, 0)), r * 0.45, 0.01, r * 0.45, col(0x3f7a30), col(0x5a9a3a), { w: 5, h: 2 });
      }
    }
    c.aphids(0.05, H * 0.6, 0, 0.14);
  },
  strawberry(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.22) return c.cotyledons(0x68b848, 0.07);
    const g = ramp(p, 0.15, 0.6);
    for (let i = 0; i < 5 + Math.round(3 * g); i++) {
      const yaw = (i / 7) * TAU + c.rnd(-0.2, 0.2) + c.v, h0 = 0.05 + 0.04 * g, L = 0.12 + 0.1 * g;
      const tip = V(Math.cos(yaw) * L * 0.7, h0 + 0.05, Math.sin(yaw) * L * 0.7);
      b.tube([V(0, 0.02, 0), V(Math.cos(yaw) * L * 0.4, h0 + 0.04, Math.sin(yaw) * L * 0.4), tip], 0.006, 0.004, c.c(0x5a8a32), c.c(0x5a8a32), 4);
      for (let k = -1; k <= 1; k++) b.leaf(tip.clone(), yaw + k * 0.8, 0.35 - Math.abs(k) * 0.1, 0.11 + 0.07 * g, 0.06, 0.4 + c.droop, c.c(0x3b8a3f), c.c(0x6cc059), { wave: 1.2, fold: 0.4, shape: 'serrate', lobes: 5 });
    }
    const blooms = 5;
    for (let i = 0; i < blooms; i++) {
      const yaw = i * 1.3 + c.v, d = 0.13 + 0.04 * (i % 2), y = 0.15 + 0.03 * (i % 3), pos = V(Math.cos(yaw) * d, y, Math.sin(yaw) * d);
      b.tube([V(Math.cos(yaw) * 0.02, 0.03, Math.sin(yaw) * 0.02), pos], 0.004, 0.003, c.c(0x6a9a3a), c.c(0x6a9a3a), 3);
      if (c.openT > 0 && c.petalFade > 0 && i < 4) {
        for (let k = 0; k < 5; k++) b.petal(pos, k * TAU / 5, 0.6 - 0.4 * c.openT, 0.062 * c.openT * c.petalFade + 0.006, 0.026, 0.2, col(0xfdfcf4), col(0xffffff));
        b.ball(pos.clone().add(V(0, 0.005, 0)), 0.02, 0.016, 0.02, col(0xf5c42a), col(0xd8a21a), { w: 5, h: 3 });
      }
      if (c.fruitT > 0 && i >= 2) {
        const r = 0.05 + 0.1 * c.fruitT, ripe = ramp(c.p, 0.8, 1);
        const fc = col(0xcfe0a0).lerp(col(0xe0242f), ripe);
        b.ball(pos.clone().add(V(0, -r * 0.7, 0)), r * 0.85, r * 1.1, r * 0.85, tint(fc, c.wilt), tint(fc.clone().multiplyScalar(0.7), c.wilt), { w: 7, h: 5, bump: 0.05 });
        b.ball(pos.clone().add(V(0, r * 0.1, 0)), r * 0.7, 0.008, r * 0.7, col(0x3a8a3a), col(0x5aaa4a), { w: 5, h: 2 });
      }
    }
    c.aphids(0, 0.1, 0, 0.14);
  },
  pumpkin(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x76c24e, 0.1);
    const g = ramp(p, 0.15, 0.6);
    const vines = [[0.2, 0.55], [2.4, 0.4], [4.1, 0.5]];
    vines.forEach(([yaw0, len], vi) => {
      const L = len * g + 0.04, yaw = yaw0 + c.v * 0.5;
      const pts = curve([V(0, 0.03, 0), V(Math.cos(yaw) * L * 0.4, 0.05, Math.sin(yaw) * L * 0.4 + 0.04), V(Math.cos(yaw + 0.5) * L, 0.04, Math.sin(yaw + 0.5) * L)], 7);
      b.tube(pts, 0.012, 0.006, c.c(0x4a7a2e), c.c(0x72a83e), 5);
      const nl = 2 + Math.round(2 * g);
      for (let k = 1; k <= nl; k++) {
        const pt = pts[Math.min(pts.length - 1, Math.round((k / (nl + 0.5)) * (pts.length - 1)))];
        const ly = yaw + (k % 2 ? 1.5 : -1.5);
        b.tube([pt, pt.clone().add(V(Math.cos(ly) * 0.08, 0.12 * g + 0.04, Math.sin(ly) * 0.08))], 0.006, 0.004, c.c(0x4a7a2e), c.c(0x4a7a2e), 3);
        b.leaf(pt.clone().add(V(Math.cos(ly) * 0.08, 0.12 * g + 0.04, Math.sin(ly) * 0.08)), ly, 0.2, (0.15 + 0.09 * g), 0.15 + 0.08 * g, 0.6 + c.droop, c.c(0x3a7a30), c.c(0x74b248), { wave: 1.8, fold: 0.3, shape: 'lobed', lobes: 5, seg: 8 });
      }
    });
    if (c.openT > 0 && c.petalFade > 0) {
      const o = V(0.06, 0.18, 0.04);
      for (let k = 0; k < 5; k++) b.petal(o, k * TAU / 5, 0.9 - 0.6 * c.openT, 0.07 * c.openT * c.petalFade + 0.01, 0.03, 0.4, col(0xf0a010), col(0xffd04a));
    }
    if (c.fruitT > 0) {
      const r = 0.05 + 0.23 * c.fruitT, ripe = ramp(c.p, 0.85, 1);
      const fc = col(0x7ba04a).lerp(col(0xea7e1c), ripe);
      b.ball(V(0.2, r * 0.9, 0.16), r, r * 0.85, r, tint(fc, c.wilt), tint(fc.clone().multiplyScalar(0.8), c.wilt), { w: 14, h: 8, ribs: 9, ribDepth: 0.09 });
      b.tube([V(0.2, r * 1.6, 0.16), V(0.2, r * 1.9, 0.16)], 0.014, 0.01, col(0x6a8a3a), col(0x5a7a2e), 5);
    }
    c.aphids(0.1, 0.1, 0.05, 0.2);
  },
  pea(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x78c850, 0.07);
    const g = ramp(p, 0.15, 0.6), H = 0.12 + 0.95 * g;
    // spiral vine winding up a trellis string
    const pts = [];
    for (let i = 0; i <= 12; i++) { const f = i / 12; pts.push(V(Math.sin(f * 14 + c.v) * 0.04 * (0.4 + f), f * H, Math.cos(f * 14 + c.v) * 0.04 * (0.4 + f))); }
    b.tube(pts, 0.014, 0.008, c.c(0x4a8a32), c.c(0x78b84a), 4);
    for (let i = 1; i < 12; i += 1) {
      const f = i / 12, pt = pts[i], yaw = i * 1.9 + c.v;
      if (c.rnd() < 0.15) continue;
      b.leaf(pt, yaw, 0.2, 0.14 + 0.08 * g, 0.09, 0.3 + c.droop, c.c(0x4f9a3f), c.c(0x8ad464), { wave: 0.8, fold: 0.3, shape: 'round' });
      if (i % 3 === 0) b.tube(curve([pt, pt.clone().add(V(Math.cos(yaw) * 0.04, 0.03, Math.sin(yaw) * 0.04)), pt.clone().add(V(Math.cos(yaw) * 0.02, 0.07, Math.sin(yaw) * 0.01))], 4), 0.0025, 0.002, c.c(0x6aa83e), c.c(0x6aa83e), 3);
      if (c.openT > 0 && c.petalFade > 0 && i % 3 === 1 && f > 0.35) {
        for (let k = 0; k < 4; k++) b.petal(pt.clone().add(V(Math.cos(yaw) * 0.05, 0.015, Math.sin(yaw) * 0.05)), yaw + k * 0.7 - 1, 0.5, 0.06 * c.openT, 0.035, 0.3, col(0xfdf4f4), col(0xf6c6de));
      }
      if (c.fruitT > 0 && i % 2 === 0 && f > 0.25) {
        const L = 0.04 + 0.17 * c.fruitT, ripe = ramp(c.p, 0.85, 1);
        const base = pt.clone().add(V(Math.cos(yaw) * 0.04, -0.01, Math.sin(yaw) * 0.04));
        b.tube(curve([base, base.clone().add(V(Math.cos(yaw) * L * 0.4, -L * 0.5, Math.sin(yaw) * L * 0.4)), base.clone().add(V(Math.cos(yaw) * L * 0.5, -L, Math.sin(yaw) * L * 0.5))], 5), 0.024 * (0.5 + ripe * 0.5), 0.01, tint(col(0x7ac24a).lerp(col(0xa9d65a), ripe), c.wilt), tint(col(0x6ab03e), c.wilt), 5);
      }
    }
    c.aphids(0, H * 0.5, 0, 0.1);
  },
  sunflower(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x7ac85a, 0.09);
    const g = ramp(p, 0.15, 0.62), H = 0.18 + 1.35 * g;
    const bend = 0.0 + ramp(p, 0.9, 1) * 0.28 + c.droop * 0.15;
    const stem = curve([V(0, 0, 0), V(0.01, H * 0.4, 0), V(0.04, H * 0.8, 0), V(0.05 + bend * 0.5, H, 0)], 8);
    b.tube(stem, 0.03 * (0.4 + g * 0.6), 0.02, c.c(0x4f8f30), c.c(0x6aa83e), 6);
    const nl = Math.round(2 + 5 * g);
    for (let i = 0; i < nl; i++) {
      const f = (i + 0.6) / (nl + 1.2), pt = stem[Math.round(f * (stem.length - 1))], yaw = i * 2.4 + c.v;
      b.leaf(pt, yaw, 0.5 - f * 0.3, (0.22 + 0.12 * Math.sin(f * PI)) * (0.4 + 0.6 * g), 0.2 * (0.5 + 0.5 * g), 0.9 + c.droop, c.c(0x3b8a2f), c.c(0x72b448), { wave: 1.4, fold: 0.5, shape: 'round' });
    }
    const top = stem[stem.length - 1];
    const budR = 0.04 + 0.06 * ramp(p, 0.55, 0.72);
    const faceDown = ramp(p, 0.88, 1) * 0.9 + c.droop * 0.4;
    if (p >= 0.45) {
      const hx = top.x, hy = top.y;
      if (c.openT <= 0.01) {
        b.ball(V(hx, hy, 0), budR, budR * 0.8, budR, col(0x6aa040), col(0x4a8030), { w: 8, h: 5 });
        for (let k = 0; k < 8; k++) b.petal(V(hx, hy, 0), k * TAU / 8, 1.1, budR * 1.4, 0.02, 0.2, col(0x6aa040), col(0x8ac060));
      } else {
        const R = 0.11 + 0.2 * c.openT;
        for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 14; k++) b.leaf(V(hx, hy + 0.01 * ring, 0), k * TAU / 14 + ring * 0.22, 0.0 - faceDown * 0.5 + 0.18 * (1 - c.openT) + 0.2, R * (1.1 - ring * 0.12) + 0.04, 0.05, 0.1 + faceDown * 0.5, c.c(0xf0a818), c.c(0xffd22a), { wave: 0.4, fold: 0.3 });
        b.ball(V(hx, hy + 0.012, 0), R * 0.62, 0.025, R * 0.62, col(0x6a4420), col(0x3a2412), { w: 10, h: 3, bump: 0.06 });
        const seeds = ramp(c.p, 0.9, 1);
        if (seeds > 0) b.ball(V(hx, hy + 0.025, 0), R * 0.5, 0.012, R * 0.5, col(0x2a1c10).lerp(col(0x6a4420), 1 - seeds), col(0x2a1c10), { w: 8, h: 2 });
      }
    }
    c.aphids(0.02, H * 0.55, 0, 0.1);
  },
  lavender(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x8ab86a, 0.06);
    const g = ramp(p, 0.15, 0.65);
    for (let i = 0; i < 14; i++) {
      const yaw = (i / 14) * TAU + c.v, lean = 0.12 + 0.14 * (i % 3) / 2, H = (0.2 + 0.32 * g) * (0.75 + 0.35 * c.r());
      const pts = curve([V(0, 0.01, 0), V(Math.cos(yaw) * lean * 0.5, H * 0.5, Math.sin(yaw) * lean * 0.5), V(Math.cos(yaw) * lean, H, Math.sin(yaw) * lean)], 4);
      b.tube(pts, 0.006, 0.004, c.c(0x6a9a5a), c.c(0x86b66a), 4);
      b.leaf(pts[1], yaw, 0.5, 0.1, 0.012, 0.4 + c.droop, c.c(0x6a9a5a), c.c(0x9ac28a));
      if (c.bloomT > 0) {
        const L = (0.015 + 0.075 * c.bloomT) * (c.petalFade), top = pts[pts.length - 1];
        const bud = col(0x7a8a5a).lerp(col(0x8b63d0), c.openT);
        b.tube([top, top.clone().add(V(0, L, 0))], 0.012, 0.005, tint(bud, c.wilt * 0.5), tint(bud.clone().lerp(col(0xc9a8f0), 0.4), c.wilt * 0.5), 5);
      }
    }
    c.aphids(0, 0.2, 0, 0.12);
  },
  tulip(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x7ac86a, 0.07);
    const g = ramp(p, 0.15, 0.6), H = 0.1 + 0.34 * g;
    for (let k = 0; k < 3; k++) b.leaf(V(0, 0.01, 0), k * 2.1 + c.v, 1.0, 0.2 + 0.14 * g, 0.09, 0.45 + c.droop, c.c(0x3a8a4a), c.c(0x72bc6a), { fold: 0.5, shape: 'lance' });
    const stem = curve([V(0, 0, 0), V(0.01, H * 0.5, 0), V(0.0, H, 0.01)], 4);
    if (p > 0.3) b.tube(stem, 0.01, 0.008, c.c(0x4a9a4a), c.c(0x6ab85a), 5);
    const top = V(0, H + 0.01, 0.01);
    const pc = [col(0xe0405a), col(0xf08ab0), col(0xf2c230)][c.v % 3];
    if (c.bloomT > 0 && p > 0.3) {
      const open = c.openT, size = 0.035 + 0.04 * c.bloomT;
      for (let k = 0; k < 6; k++) b.petal(top, k * TAU / 6 + (k % 2) * 0.5, 1.45 - 0.5 * open, size * (k % 2 ? 1 : 1.12) + 0.01, 0.026 + 0.02 * open, 0.55 + 0.25 * (1 - open), tint(pc.clone().multiplyScalar(0.75), c.wilt * 0.6), tint(pc, c.wilt * 0.6));
      if (open > 0.5) b.ball(top.clone().add(V(0, 0.015, 0)), 0.012, 0.012, 0.012, col(0x3a2a14), col(0x6a4a1a), { w: 5, h: 3 });
    }
    c.aphids(0, 0.1, 0, 0.1);
  },
  rose(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x6aaa4a, 0.06);
    const g = ramp(p, 0.15, 0.6), H = 0.12 + 0.5 * g;
    const tips = [];
    for (let i = 0; i < 5; i++) {
      const yaw = (i / 5) * TAU + c.v, lean = 0.12 + 0.1 * (i % 2), h = H * (0.7 + 0.4 * c.r());
      const pts = curve([V(0, 0, 0), V(Math.cos(yaw) * lean * 0.5, h * 0.55, Math.sin(yaw) * lean * 0.5), V(Math.cos(yaw) * lean, h, Math.sin(yaw) * lean)], 5);
      b.tube(pts, 0.012, 0.005, col(0x6a3a2a).lerp(col(0x4a7a32), 0.3), c.c(0x4a7a32), 4);
      for (let k = 1; k < pts.length; k++) {
        const yy = yaw + k * 1.7;
        for (let s = -1; s <= 1; s += 2) b.leaf(pts[k], yy + s * 0.9, 0.3, 0.1 * (0.4 + 0.6 * g), 0.05, 0.5 + c.droop, c.c(0x2f6a38), c.c(0x5aa044), { wave: 0.9, fold: 0.35, shape: 'serrate', lobes: 5 });
      }
      tips.push(pts[pts.length - 1]);
    }
    if (c.bloomT > 0 && c.petalFade > 0) {
      tips.forEach((t, i) => {
        if (i > 1 + Math.round(3 * c.bloomT)) return;
        const open = c.openT, size = 0.04 + 0.035 * c.bloomT;
        const pc = [col(0xd0305a), col(0xe9567a), col(0xc02a4a)][(i + c.v) % 3];
        for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 5; k++) b.petal(t, k * TAU / 5 + ring * 0.6, 1.5 - ring * 0.2 - 0.6 * open, size * (1 - ring * 0.25), 0.03 * (1 - ring * 0.15), 0.8 - ring * 0.2, tint(pc.clone().multiplyScalar(0.6), c.wilt * 0.6), tint(pc, c.wilt * 0.6));
      });
    }
    c.aphids(0, H * 0.7, 0, 0.14);
  },
  fern(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x5aaa6a, 0.06);
    const g = ramp(p, 0.15, 0.9);
    const n = 6 + Math.round(4 * g);
    for (let i = 0; i < n; i++) {
      const yaw = (i / n) * TAU + c.rnd(-0.2, 0.2) + c.v, L = (0.26 + 0.32 * g) * (0.7 + 0.5 * c.r()), pitch = 0.9 - (i % 3) * 0.2;
      const dir = V(Math.cos(yaw), 0, Math.sin(yaw));
      const pts = curve([V(0, 0.02, 0), dir.clone().multiplyScalar(L * 0.35).add(V(0, L * 0.4 * Math.sin(pitch), 0)), dir.clone().multiplyScalar(L * 0.8).add(V(0, L * 0.5 * Math.sin(pitch) - (0.1 + c.droop * 0.2) * L, 0))], 8);
      b.tube(pts, 0.007, 0.002, c.c(0x4a7a3a), c.c(0x6aaa5a), 4);
      for (let k = 2; k < pts.length; k++) {
        const f = k / (pts.length - 1), sz = 0.09 * (1 - f * 0.7) * (0.5 + 0.5 * g);
        for (const s of [-1, 1]) b.leaf(pts[k], yaw + s * 1.25, 0.1 - f * 0.3, sz, 0.018, 0.5, c.c(0x2f8a4f), c.c(0x6ac888), { seg: 2, fold: 0.1 });
      }
    }
    c.aphids(0, 0.15, 0, 0.14);
  },
  apple(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    const g = ramp(p, 0.04, 0.8), H = 0.2 + 1.75 * g;
    const trunk = curve([V(0, 0, 0), V(0.03, H * 0.35, 0.02), V(-0.02, H * 0.7, 0), V(0.0, H, 0.01)], 7);
    b.tube(trunk, 0.05 * (0.4 + 0.6 * g) + 0.01, 0.025 * g + 0.006, col(0x5a3d26), col(0x7a5636), 7);
    if (p < 0.22) { b.leaf(V(0.01, H * 0.8, 0), c.v, 0.8, 0.09, 0.045, 0.4, c.c(0x4f9a3f), c.c(0x8ad464)); b.leaf(V(0.01, H * 0.8, 0), c.v + PI, 0.8, 0.09, 0.045, 0.4, c.c(0x4f9a3f), c.c(0x8ad464)); return; }
    const nb = Math.round(3 + 4 * g);
    const R = 0.15 + 0.5 * g;
    for (let i = 0; i < nb; i++) {
      const yaw = (i / nb) * TAU + c.v, f = 0.55 + 0.4 * (i % 3) / 2, base = trunk[Math.round(f * (trunk.length - 1))];
      const end = base.clone().add(V(Math.cos(yaw) * R * 0.9, 0.1 + 0.25 * g * (i % 2), Math.sin(yaw) * R * 0.9));
      b.tube(curve([base, base.clone().lerp(end, 0.5).add(V(0, 0.07, 0)), end], 4), 0.02 * g + 0.006, 0.01, col(0x6a4a2e), col(0x6a4a2e), 5);
      // leaf clump: a few lobes of foliage instead of one sphere
      const leafy = ramp(p, 0.2, 0.5);
      for (let k = 0; k < 3; k++) {
        const o = end.clone().add(V(c.rnd(-0.1, 0.1) * R * 2, c.rnd(0, 0.12) * g + 0.03, c.rnd(-0.1, 0.1) * R * 2));
        const r = (0.12 + 0.2 * g) * leafy * (0.8 + 0.4 * c.r());
        b.ball(o, r * 1.15, r * 0.82, r * 1.15, tint(col(0x76b04a), c.wilt), tint(col(0x3f7a30), c.wilt), { w: 9, h: 6, bump: 0.18, bumpSeed: i + k * 3 });
        if (c.openT > 0 && c.petalFade > 0) for (let q = 0; q < 6; q++) {
          const a = c.rnd(0, TAU), t = c.rnd(0.5, 1) * r;
          b.ball(o.clone().add(V(Math.cos(a) * t, c.rnd(-0.2, 0.7) * r, Math.sin(a) * t)), 0.025 * c.openT + 0.008, 0.02, 0.025 * c.openT + 0.008, col(0xfff4f6), col(0xf7c6d4), { w: 4, h: 3 });
        }
        if (c.fruitT > 0) {
          const ripe = ramp(c.p, 0.88, 1), fr = 0.03 + 0.07 * c.fruitT; // hang below the canopy edge so the apples read from the camera
          const fc = col(0x9cc84a).lerp(col(0xd8302a), ripe);
          b.ball(o.clone().add(V(c.rnd(-0.9, 0.9) * r, -r * 0.8, c.rnd(-0.9, 0.9) * r)), fr, fr * 0.95, fr, tint(fc, c.wilt), tint(fc.clone().multiplyScalar(0.78), c.wilt), { w: 7, h: 5 });
        }
      }
    }
    c.aphids(0, H * 0.7, 0, 0.25);
  },
  // Moonpetal lily: round teal pads around a tall lotus bloom of violet-to-white petals with a golden heart.
  moonpetal(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x4aa88a, 0.08);
    const g = ramp(p, 0.15, 0.6);
    for (let i = 0; i < 5; i++) {
      const yaw = (i / 5) * TAU + c.v, d = 0.13 + 0.05 * (i % 2), r = (0.07 + 0.09 * g) * (0.85 + 0.3 * ((i * 7) % 5) / 4);
      b.ball(V(Math.cos(yaw) * d, 0.02 + 0.006 * i, Math.sin(yaw) * d), r, 0.012, r, c.c(0x4ac09a), c.c(0x1f7a62), { w: 12, h: 3 });
    }
    if (c.bloomT > 0) {
      const open = c.openT, t = c.bloomT, H = 0.1 + 0.1 * t;
      b.tube([V(0, 0, 0), V(0.01, H * 0.5, 0), V(0, H, 0)], 0.014, 0.01, c.c(0x2f8a6a), c.c(0x5ac0a0), 5);
      for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 8; k++) {
        const len = (0.24 + 0.12 * t) * (1 - ring * 0.2), pitch = 1.35 - ring * 0.1 - 0.75 * open + ring * 0.2;
        b.petal(V(0, H, 0), k * TAU / 8 + ring * 0.39, pitch, len, 0.07 + 0.03 * open, 0.55, col(0x3a0cb0).lerp(col(0x6a3ae0), ring / 3), col(0x9a6cf0));
      }
      b.ball(V(0, H + 0.015, 0), 0.03, 0.028, 0.03, col(0xfff2a8), col(0xffc83a), { w: 6, h: 4 });
    }
  },
  emberGourd(c) {
    const { b, p } = c;
    if (p < 0.06) return c.seedMound();
    if (p < 0.2) return c.cotyledons(0x5a9a3a, 0.1);
    const g = ramp(p, 0.15, 0.6);
    for (let v = 0; v < 3; v++) {
      const yaw = v * 2.1 + c.v * 0.6, L = 0.5 * g + 0.05;
      const pts = curve([V(0, 0.03, 0), V(Math.cos(yaw) * L * 0.5, 0.06, Math.sin(yaw) * L * 0.5), V(Math.cos(yaw + 0.4) * L, 0.04, Math.sin(yaw + 0.4) * L)], 6);
      b.tube(pts, 0.011, 0.005, c.c(0x3a6a2a), c.c(0x6a9a38), 5);
      for (let k = 2; k < pts.length; k += 2) b.leaf(pts[k], yaw + (k % 4 ? 1.4 : -1.4), 0.25, 0.12 * (0.5 + g * 0.5), 0.07, 0.6 + c.droop, c.c(0x2f6a2c), c.c(0x6a9a38), { wave: 1.2, fold: 0.5, pointy: 0.4 });
    }
    if (c.openT > 0 && c.petalFade > 0) for (let k = 0; k < 5; k++) b.petal(V(0.06, 0.15, 0.04), k * TAU / 5, 1.0 - 0.5 * c.openT, 0.06 * c.openT, 0.025, 0.5, col(0xc8341e), col(0xff8a2a));
    if (c.fruitT > 0) {
      const r = 0.03 + 0.1 * c.fruitT, ripe = ramp(c.p, 0.8, 1);
      const fc = col(0x8a5a2a).lerp(col(0xff4a14), ripe);
      b.ball(V(0.15, r * 0.9, 0.12), r * 0.85, r * 1.1, r * 0.85, tint(fc.clone().lerp(col(0xffb040), 0.4), c.wilt), tint(fc.clone().multiplyScalar(0.7), c.wilt), { w: 12, h: 8, ribs: 7, ribDepth: 0.14, bump: 0.05 });
      for (let k = 0; k < 7; k++) { const a = k * TAU / 7; b.tube([V(0.15 + Math.cos(a) * r * 0.7, r * 1.1, 0.12 + Math.sin(a) * r * 0.7), V(0.15 + Math.cos(a) * r * 0.85, r * 1.5, 0.12 + Math.sin(a) * r * 0.85)], 0.012, 0.002, col(0xffd070), col(0xff5a1c), 3); }
    }
    c.aphids(0.1, 0.1, 0.05, 0.2);
  },
};
BUILDERS.cabbage = BUILDERS.cabbage;

export const EMISSIVE = { moonpetal: 0.16, emberGourd: 0.1 };
const cache = new Map();
export const PROGRESS_STEPS = 26;
// [plants per bed, scale]: small crops grow as a clump so a bed reads as planted, large ones are just scaled up.
const CLUMP = { carrot: [3, 1.7], radish: [3, 1.7], tulip: [3, 1.6], lavender: [2, 1.8], lettuce: [3, 1.5], fern: [2, 1.7], strawberry: [3, 1.6], cabbage: [1, 2.0], pea: [1, 1.8], tomato: [1, 1.6], pumpkin: [1, 1.7], rose: [1, 1.7], sunflower: [1, 1.4], moonpetal: [1, 1.9] };

export function plantGeometry(id, p, wilt = 0, variant = 0, pests = false) {
  const step = Math.min(PROGRESS_STEPS, Math.round(p * PROGRESS_STEPS));
  const key = `${id}|${step}|${wilt}|${variant}|${pests ? 1 : 0}`;
  let g = cache.get(key);
  if (!g) {
    const [n, k] = CLUMP[id] ?? [1, 1.2], c0 = new Ctx(id, step / PROGRESS_STEPS, wilt, variant, pests);
    for (let j = 0; j < n; j++) {
      const c = j ? new Ctx(id, step / PROGRESS_STEPS, wilt, variant + j * 3, pests) : c0;
      c.b = c0.b;
      const a = j * 2.4 + variant, r = n > 1 ? 0.24 : 0;
      c0.b.place(Math.cos(a) * r, Math.sin(a) * r, k * (j ? 0.9 : 1));
      BUILDERS[id](c);
    }
    g = c0.b.n ? c0.b.bake() : new THREE.BufferGeometry();
    cache.set(key, g);
  }
  return g;
}

export const wiltLevel = (health) => (health > 0.62 ? 0 : health > 0.3 ? 1 : 2);

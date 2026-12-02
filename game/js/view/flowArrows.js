// Irrigation inspection arrows (water overlay only). One arrow per channel tile points downstream and grows with the water the plan() really
// sends through it tonight; a smaller arrow leaves the channel toward every bed that will really be watered, sized by the units delivered.
// Channels with no water show a grey dash. All values come from sim/irrigation.js plan(): nothing here is decorative.

import * as THREE from 'three';
import { CHANNEL_TILES, DOWNSTREAM, PLOTS_BESIDE, channelCap, xyOf, heightOf } from '../sim/layout.js';

// arrow pointing +x in the ground plane: shaft and head
function arrowGeometry() {
  const sh = new THREE.Shape();
  sh.moveTo(-0.5, -0.12); sh.lineTo(0.12, -0.12); sh.lineTo(0.12, -0.3); sh.lineTo(0.5, 0); sh.lineTo(0.12, 0.3); sh.lineTo(0.12, 0.12); sh.lineTo(-0.5, 0.12); sh.closePath();
  const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2);
  return g;
}

export function buildFlowArrows(group) {
  const max = CHANNEL_TILES.length * 3 + 40;
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthTest: false });
  const mesh = new THREE.InstancedMesh(arrowGeometry(), mat, max);
  mesh.renderOrder = 5; mesh.frustumCulled = false; mesh.count = 0; group.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const COLD = new THREE.Color(0x9aa6ad), LOW = new THREE.Color(0x6fd0f0), HIGH = new THREE.Color(0x1f64d0), BED = new THREE.Color(0x35d08a);

  const put = (n, x, y, z, dx, dz, len, wid, color) => {
    q.setFromAxisAngle(up, Math.atan2(-dz, dx));
    m.compose(p.set(x, y, z), q, s.set(len, 1, wid)); mesh.setMatrixAt(n, m); mesh.setColorAt(n, color);
  };

  return {
    sync(state, plan, on, time) {
      if (!on) { mesh.count = 0; return; }
      let n = 0;
      const pulse = 1 + 0.08 * Math.sin(time * 5);
      for (const tile of CHANNEL_TILES) {
        const [x, y] = xyOf(tile), next = DOWNSTREAM.get(tile)?.[0], flow = plan.flow.get(tile) ?? 0, amount = Math.min(1, flow / channelCap(tile));
        if (next === undefined || n >= max - 8) continue;
        const [nx, ny] = xyOf(next), dx = nx - x, dz = ny - y, top = heightOf(y) + 0.16;
        if (flow < 0.05) put(n++, x + 0.5, top, y + 0.5, dx, dz, 0.35, 0.35, COLD);
        else put(n++, x + 0.5, top, y + 0.5, dx, dz, (0.55 + 0.6 * amount) * pulse, 0.45 + 0.7 * amount, c.copy(LOW).lerp(HIGH, amount));
        for (const bed of PLOTS_BESIDE.get(tile) ?? []) {
          const got = plan.delivered.get(bed) ?? 0;
          if (got < 0.05 || n >= max) continue;
          const [bx, by] = xyOf(bed), vx = bx - x, vz = by - y;
          put(n++, x + 0.5 + vx * 0.62, top + 0.02, y + 0.5 + vz * 0.62, vx, vz, 0.38 + Math.min(0.4, got * 0.1), 0.5 + Math.min(0.5, got * 0.12), BED);
        }
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}

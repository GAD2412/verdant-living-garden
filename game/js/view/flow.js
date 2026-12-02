// Mirrors the irrigation plan onto the channel water mesh (flow direction and strength) and raises/lowers the gate doors.
// Reads state only: the same plan() the nightly irrigation uses, so what the player sees flowing is what will be delivered.

import { plan } from '../sim/irrigation.js';
import { CHANNEL_TILES, DOWNSTREAM, channelCap, xyOf } from '../sim/layout.js';
import { lerp } from '../sim/rng.js';

export function syncFlow(world, state) {
  const p = plan(state);
  const attr = world.channelWater.geometry.getAttribute('aFlow');
  CHANNEL_TILES.forEach((tile, n) => {
    const [x, y] = xyOf(tile);
    const next = DOWNSTREAM.get(tile)?.[0];
    let dx = 0, dz = 1;
    if (next !== undefined) { const [nx, ny] = xyOf(next); dx = nx - x; dz = ny - y; }
    const amount = Math.min(1, (p.flow.get(tile) ?? 0) / channelCap(tile));
    for (let k = 0; k < 4; k++) attr.setXYZ(n * 4 + k, dx, dz, amount);
  });
  attr.needsUpdate = true;
  return p;
}

export function animateGates(world, state, dt) {
  for (const [id, g] of world.gates) {
    const open = state.gates[id] ?? 1;
    g.door.position.y = lerp(g.door.position.y, 0.17 + open * 0.3, 1 - Math.exp(-dt * 8));
    g.wheel.rotation.z = lerp(g.wheel.rotation.z, open * Math.PI, 1 - Math.exp(-dt * 4));
  }
}

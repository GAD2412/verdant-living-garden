// Water network. Each day the reservoir pushes water through the open gates; every channel tile has a capacity,
// passes what it can downstream, and waters the plots beside it. plan() previews a day without changing the state.

import { KIND, CHANNEL_ORDER, DOWNSTREAM, PLOTS_BESIDE, RESERVOIR_OUTLET, GATES, channelCap, idx, xyOf, POND_OUTLETS, isChannelKind } from './layout.js';
import { CAP_UNITS } from './garden.js';
import { clamp } from './rng.js';

const gateAt = new Map(GATES.map((g) => [idx(g.x, g.y), g.id]));
export const gateOpen = (state, id) => state.gates[id] ?? 1;
const supply = (state) => Math.min(state.reservoir.level, channelCap(RESERVOIR_OUTLET) * (state.upgrades.pump ? 1.5 : 1));

// Returns { flow: Map tile->units carried, lost, delivered: Map plot->units, used, starved: tiles that wanted water }.
// Gates scale flow: 0 closed, 0.5 half, 1 open. A tile splits what it receives evenly among its open downstream tiles.
export function plan(state, overrides = null) {
  const gates = overrides ? { ...state.gates, ...overrides } : state.gates;
  const flow = new Map();
  const delivered = new Map();
  let used = 0;
  const open = gates.A ?? 1;
  const start = supply(state) * open;
  flow.set(RESERVOIR_OUTLET, Math.min(start, channelCap(RESERVOIR_OUTLET)));
  for (const i of CHANNEL_ORDER) {
    let q = flow.get(i) ?? 0;
    if (q <= 0) continue;
    q = Math.min(q, channelCap(i));
    flow.set(i, q);
    // Plots beside this tile drink first, proportional to their thirst.
    const sips = PLOTS_BESIDE.get(i);
    const want = sips.map((p) => ({ p, w: thirst(state, p) })).filter((s) => s.w > 0);
    const totalWant = want.reduce((s, x) => s + x.w, 0);
    const give = Math.min(q * 0.5, totalWant);
    if (totalWant > 0) for (const s of want) {
      const g = give * (s.w / totalWant);
      delivered.set(s.p, (delivered.get(s.p) ?? 0) + g);
      used += g;
    }
    q -= give;
    if (POND_OUTLETS.has(i)) q *= 0.9;
    const outs = (DOWNSTREAM.get(i) ?? []).filter((n) => (gateAt.has(n) ? (gates[gateAt.get(n)] ?? 1) > 0 : true));
    if (!outs.length) { used += 0; continue; }
    for (const n of outs) {
      const gOpen = gateAt.has(n) ? (gates[gateAt.get(n)] ?? 1) : 1;
      const share = (q / outs.length) * gOpen;
      flow.set(n, (flow.get(n) ?? 0) + share);
    }
  }
  const drawn = Math.min(start, state.reservoir.level, sumDraw(flow, delivered));
  return { flow, delivered, drawn, supply: start };
}

function sumDraw(flow, delivered) {
  let d = 0;
  for (const v of delivered.values()) d += v;
  // Channel loss: water that ran to the dead ends and drained away.
  for (const [i, q] of flow) if ((DOWNSTREAM.get(i) ?? []).length === 0) d += q * 0.5;
  return d;
}

// Channels top beds up to field capacity, inside every crop's comfortable band; wet-loving species need the pond or the can.
const FIELD_CAP = 0.7;

// How much water a plot would accept: only dug beds, up to field capacity (bedded plants drink fully, empty beds a third).
function thirst(state, i) {
  const t = state.tiles[i];
  if (!t || !t.prep) return 0;
  return Math.max(0, FIELD_CAP - t.m) * CAP_UNITS * (state.plants[i] ? 1 : 0.35);
}

export function applyIrrigation(state) {
  const p = plan(state);
  for (const [i, units] of p.delivered) {
    const t = state.tiles[i];
    t.m = clamp(t.m + units / CAP_UNITS, 0, 1.15);
  }
  state.reservoir.level = Math.max(0, state.reservoir.level - p.drawn);
  return p;
}

// What the player sees when hovering a gate: current vs. proposed setting, plots that gain or lose water.
export function previewGate(state, gateId, value) {
  const cur = plan(state);
  const next = plan(state, { [gateId]: value });
  const rows = [];
  const all = new Set([...cur.delivered.keys(), ...next.delivered.keys()]);
  for (const i of all) {
    const a = cur.delivered.get(i) ?? 0, b = next.delivered.get(i) ?? 0;
    if (Math.abs(a - b) > 0.05) rows.push({ tile: i, before: a, after: b, plant: state.plants[i]?.sp ?? null });
  }
  rows.sort((x, y) => Math.abs(y.after - y.before) - Math.abs(x.after - x.before));
  return { rows, drawnBefore: cur.drawn, drawnAfter: next.drawn };
}

export const isGateTile = (i) => gateAt.has(i);
export const gateIdAt = (i) => gateAt.get(i);

// The terraced garden map: what every tile is, how high each terrace stands, and how water can flow between channel tiles.
// Tile characters:  . grass   = path   ^ stair   p plot   o orchard plot   k trellis plot   g greenhouse plot
//   S trunk channel   ~ branch channel   B bridge over channel   A b c d e f gates   R reservoir   O pond
//   H cottage   G greenhouse frame   M market   F festival ground   T large tree

export const W = 30;
export const H = 22;
export const idx = (x, y) => y * W + x;
export const xyOf = (i) => [i % W, Math.floor(i / W)];
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

const rows = Array.from({ length: H }, () => Array(W).fill('.'));
const put = (x, y, c) => { rows[y][x] = c; };
const rect = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, c); };

// Terrace 0 (top): reservoir, cottage, herb beds, orchard.
rect(12, 0, 17, 2, 'R');
put(14, 3, 'A'); put(14, 4, 'S'); put(14, 5, 'B');
rect(2, 1, 6, 3, 'H');
rect(8, 3, 13, 4, 'p');
rect(15, 3, 20, 3, 'p');
put(15, 4, 'b'); rect(16, 4, 27, 4, '~');
rect(21, 2, 27, 3, 'o'); rect(21, 5, 27, 5, 'o');
rect(1, 5, 20, 5, '='); put(4, 4, '='); put(14, 5, 'B');
for (const [x, y] of [[0, 1], [1, 0], [8, 1], [9, 2], [19, 1], [20, 0], [29, 1], [28, 2]]) put(x, y, 'T');

// Terrace 1: vegetable beds either side of the trunk.
rect(14, 6, 14, 10, 'S'); put(14, 8, 'S');
put(13, 8, 'c'); rect(2, 8, 12, 8, '~');
put(15, 8, 'd'); rect(16, 8, 27, 8, '~');
rect(2, 6, 13, 7, 'p'); rect(2, 9, 13, 10, 'p');
rect(15, 6, 27, 7, 'p'); rect(15, 9, 27, 10, 'p');
rect(2, 9, 7, 9, 'k');
rect(1, 11, 28, 11, '='); put(14, 11, 'B');

// Terrace 2: flower garden, greenhouse.
rect(14, 12, 14, 17, 'S'); put(14, 18, 'B');
put(13, 14, 'e'); rect(4, 14, 12, 14, '~');
put(15, 14, 'f'); rect(16, 14, 27, 14, '~');
rect(4, 12, 13, 13, 'p'); rect(4, 15, 13, 16, 'p');
rect(15, 12, 27, 13, 'p'); rect(15, 15, 18, 16, 'p'); rect(26, 15, 27, 16, 'p');
rect(19, 15, 25, 17, 'G'); rect(20, 15, 24, 16, 'g'); put(22, 17, '=');
rect(1, 17, 13, 17, '='); rect(26, 17, 28, 17, '=');
for (const [x, y] of [[1, 7], [1, 10], [1, 13], [1, 15], [3, 2], [28, 8], [28, 13]]) if (rows[y][x] === '.') put(x, y, 'T');

// Terrace 3: pond, market, festival ground.
rect(9, 19, 19, 21, 'O');
rect(23, 19, 27, 20, 'M'); rect(20, 19, 22, 21, 'F'); rect(23, 21, 27, 21, 'F');
rect(1, 18, 28, 18, '='); put(14, 18, 'B');

// Spines (stairs at each terrace edge) joining the path rows.
for (const x of [0, 29]) { rect(x, 5, x, 21, '='); for (const y of [6, 12, 18]) put(x, y, '^'); }
for (const y of [6, 12, 18]) { if (rows[y][1] === '=') put(1, y, '='); }

export const GRID = rows.map((r) => r.join(''));
export const KIND = new Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) KIND[idx(x, y)] = rows[y][x];

// Terrace heights by row band (world units); the view builds walls where neighbouring heights differ.
export const TERRACE_ROWS = [0, 6, 12, 18];
export const TERRACE_HEIGHT = [3, 2, 1, 0];
export const terraceOf = (y) => (y < 6 ? 0 : y < 12 ? 1 : y < 18 ? 2 : 3);
export const heightOf = (y) => TERRACE_HEIGHT[terraceOf(y)];

export const PLOT_CHARS = 'pokg';
export const CHANNEL_CHARS = 'S~BAbcdef';
export const GATE_CHARS = 'Abcdef';
export const isPlotKind = (c) => PLOT_CHARS.includes(c);
export const isChannelKind = (c) => CHANNEL_CHARS.includes(c);
export const isWaterKind = (c) => c === 'R' || c === 'O' || isChannelKind(c);
export const isWalkableKind = (c) => '.=^pokgBF'.includes(c);

export const GATES = [
  { id: 'A', name: 'Reservoir sluice', x: 14, y: 3 },
  { id: 'b', name: 'Orchard gate', x: 15, y: 4 },
  { id: 'c', name: 'Vegetable gate West', x: 13, y: 8 },
  { id: 'd', name: 'Vegetable gate East', x: 15, y: 8 },
  { id: 'e', name: 'Flower gate', x: 13, y: 14 },
  { id: 'f', name: 'Greenhouse gate', x: 15, y: 14 },
];

export const CHANNEL_TILES = [];
export const PLOT_TILES = [];
export const POND_TILES = [];
for (let i = 0; i < W * H; i++) {
  const c = KIND[i];
  if (isChannelKind(c)) CHANNEL_TILES.push(i);
  else if (isPlotKind(c)) PLOT_TILES.push(i);
  else if (c === 'O') POND_TILES.push(i);
}

export const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function neighbors4(i) {
  const [x, y] = xyOf(i);
  const out = [];
  for (const [dx, dy] of N4) if (inBounds(x + dx, y + dy)) out.push(idx(x + dx, y + dy));
  return out;
}

// Water flows from the reservoir sluice A outward: each channel tile points at the neighbours that are farther away.
const dist = new Map([[idx(14, 3), 0]]);
const queue = [idx(14, 3)];
for (let q = 0; q < queue.length; q++) {
  const i = queue[q];
  for (const n of neighbors4(i)) if (isChannelKind(KIND[n]) && !dist.has(n)) { dist.set(n, dist.get(i) + 1); queue.push(n); }
}
export const CHANNEL_ORDER = queue;
export const CHANNEL_DIST = dist;
export const DOWNSTREAM = new Map();
export const PLOTS_BESIDE = new Map();
for (const i of queue) {
  DOWNSTREAM.set(i, neighbors4(i).filter((n) => isChannelKind(KIND[n]) && dist.get(n) === dist.get(i) + 1));
  PLOTS_BESIDE.set(i, neighbors4(i).filter((n) => isPlotKind(KIND[n])));
}
export const POND_OUTLETS = new Set(queue.filter((i) => neighbors4(i).some((n) => KIND[n] === 'O')));
export const RESERVOIR_OUTLET = idx(14, 3);

// Every channel tile's capacity per day: the trunk carries more than a branch.
export const channelCap = (i) => (KIND[i] === '~' || 'bcdef'.includes(KIND[i]) ? 8 : 14);

export const nearPond = (i) => {
  const [x, y] = xyOf(i);
  let best = Infinity;
  for (const p of POND_TILES) {
    const [px, py] = xyOf(p);
    best = Math.min(best, Math.hypot(px - x, py - y));
  }
  return best;
};

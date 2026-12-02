// Walking rules for the gardener: which tiles can be stepped between, a BFS route over them, and reach checks.
// Terraces are separated by walls: you only change level on a stair tile (^).

import { W, H, KIND, idx, xyOf, inBounds, isWalkableKind, terraceOf, N4 } from './sim/layout.js';

export const walkable = (i) => isWalkableKind(KIND[i]);

export function canStep(a, b) {
  if (!walkable(a) || !walkable(b)) return false;
  const [, ay] = xyOf(a), [, by] = xyOf(b);
  if (terraceOf(ay) === terraceOf(by)) return true;
  return KIND[a] === '^' || KIND[b] === '^';
}

// Route from tile `from` to the nearest tile satisfying `goal`. Returns tile indices, or null when unreachable.
export function route(from, goal) {
  if (goal(from)) return [from];
  const prev = new Map([[from, -1]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head], [cx, cy] = xyOf(cur);
    for (const [dx, dy] of N4) {
      const nx = cx + dx, ny = cy + dy;
      if (!inBounds(nx, ny)) continue;
      const n = idx(nx, ny);
      if (prev.has(n) || !canStep(cur, n)) continue;
      prev.set(n, cur);
      if (goal(n)) {
        const path = [];
        for (let t = n; t !== -1; t = prev.get(t)) path.push(t);
        return path.reverse();
      }
      queue.push(n);
    }
  }
  return null;
}

// Within arm's reach of `target` on the same terrace (the tile itself or any of its eight neighbours).
export function inReach(stand, target) {
  const [sx, sy] = xyOf(stand), [tx, ty] = xyOf(target);
  return terraceOf(sy) === terraceOf(ty) && Math.abs(sx - tx) <= 1 && Math.abs(sy - ty) <= 1;
}

export { W, H };

import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, advanceDay, tomorrowSoil } from '../game/js/sim/game.js';
import { playDay } from '../game/js/demo/autoplay.js';
import { plan } from '../game/js/sim/irrigation.js';
import { GATES } from '../game/js/sim/layout.js';

const garden = (seed, day) => { const s = newGame(seed); while (s.day < day) playDay(s); return s; };

test('the soil forecast equals what the night really does', () => {
  const s = garden(15, 20), predicted = JSON.parse(JSON.stringify(tomorrowSoil(s)));
  advanceDay(s);
  for (const k of Object.keys(predicted)) { if (!predicted[k]) continue; assert.equal(s.tiles[k].m, predicted[k].m); assert.equal(s.tiles[k].d, predicted[k].d); }
});

test('a gate override previews exactly what setting that gate then changes', () => {
  const s = garden(15, 20);
  for (const g of GATES) {
    const next = (s.gates[g.id] ?? 1) === 1 ? 0.5 : (s.gates[g.id] ?? 1) === 0.5 ? 0 : 1;
    const preview = JSON.parse(JSON.stringify(tomorrowSoil(s, { [g.id]: next })));
    const real = JSON.parse(JSON.stringify(s)); real.gates[g.id] = next; advanceDay(real);
    for (const k of Object.keys(preview)) if (preview[k]) assert.equal(real.tiles[k].m, preview[k].m, `gate ${g.id} tile ${k}`);
  }
});

test('water is conserved: beds receive no more than the reservoir sends, and the reservoir never goes negative', () => {
  const s = garden(15, 22), p = plan(s);
  let delivered = 0; for (const v of p.delivered.values()) delivered += v;
  assert.ok(delivered <= p.supply + 1e-9, 'delivered more than supplied');
  assert.ok(p.drawn <= s.reservoir.level + 1e-9);
  const before = s.reservoir.level; advanceDay(s);
  assert.ok(s.reservoir.level >= 0 && s.reservoir.level <= before + 20);
});

test('closing a gate saves reservoir water and cannot increase what downstream beds receive', () => {
  const s = garden(15, 22), open = plan(s), shut = plan(s, { c: 0 });
  assert.ok(shut.drawn <= open.drawn + 1e-9);
  let a = 0, b = 0; for (const v of open.delivered.values()) a += v; for (const v of shut.delivered.values()) b += v;
  assert.ok(b <= a + 1e-9);
});

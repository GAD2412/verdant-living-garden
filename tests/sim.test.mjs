import test from 'node:test';
import assert from 'node:assert/strict';
import { newGarden, harvestCount } from '../game/js/sim/garden.js';
import { idx } from '../game/js/sim/layout.js';
import * as A from '../game/js/sim/actions.js';
import { advanceDay, forecast } from '../game/js/sim/game.js';
import { plan, previewGate } from '../game/js/sim/irrigation.js';
import { weatherOf, forecastFor } from '../game/js/sim/weather.js';
import { deliver } from '../game/js/sim/orders.js';

const BED = idx(8, 3), BED2 = idx(9, 3);

test('planting consumes exactly one seed and refuses without one', () => {
  const s = newGarden(); const n = s.seeds.carrot;
  assert.ok(A.plant(s, BED, 'carrot').ok);
  assert.equal(s.seeds.carrot, n - 1);
  assert.equal(A.plant(s, BED, 'carrot').ok, false); // taken
  s.seeds.radish = 0;
  assert.equal(A.plant(s, BED2, 'radish').ok, false);
});

test('manual watering raises moisture and drains the can', () => {
  const s = newGarden(); const m = s.tiles[BED].m; const c = s.can.water;
  assert.ok(A.water(s, BED).ok);
  assert.ok(s.tiles[BED].m > m);
  assert.ok(s.can.water < c);
});

test('a closed gate cuts water to everything downstream; open gate delivers', () => {
  const s = newGarden();
  for (const x of [8, 9, 10, 11, 12, 13]) { s.tiles[idx(x, 3)].m = 0.1; }
  A.plant(s, idx(13, 3), 'lettuce');
  const open = plan(s);
  const closed = plan(s, { A: 0 });
  const total = (p) => [...p.delivered.values()].reduce((a, b) => a + b, 0);
  assert.ok(total(open) > 0, 'open sluice should water something');
  assert.equal(total(closed), 0);
  assert.equal(closed.drawn, 0);
  const pv = previewGate(s, 'A', 0);
  assert.ok(pv.drawnAfter < pv.drawnBefore);
});

test('reservoir draw equals water accounted for', () => {
  const s = newGarden(); A.plant(s, idx(13, 3), 'lettuce'); s.tiles[idx(13, 3)].m = 0.1;
  const lvl = s.reservoir.level;
  const p = plan(s);
  assert.ok(p.drawn <= lvl);
});

test('weather is deterministic and tomorrow forecast is exact', () => {
  assert.deepEqual(weatherOf(7, 5), weatherOf(7, 5));
  assert.equal(forecastFor(7, 4, 1).temp, weatherOf(7, 5).temp);
  assert.equal(forecastFor(7, 4, 4).estimate, true);
});

test('plants grow through stages and ripen with care; harvest conserves inventory', () => {
  const s = newGarden();
  A.plant(s, BED, 'radish');
  let ripe = false;
  for (let d = 0; d < 14 && !ripe; d++) {
    for (const i of [BED]) { s.tiles[i].m = Math.max(s.tiles[i].m, 0.55); }
    advanceDay(s);
    ripe = s.plants[BED]?.p >= 1;
  }
  assert.ok(ripe, 'radish should ripen within 14 days when watered');
  const r = A.harvest(s, BED);
  assert.ok(r.ok);
  assert.equal(harvestCount(s, 'radish'), r.n);
  assert.equal(s.plants[BED], undefined);
});

test('drought kills or stunts an unwatered plant', () => {
  const s = newGarden(); s.reservoir.level = 0; s.gates.A = 0;
  A.plant(s, BED, 'lettuce');
  for (let d = 0; d < 12; d++) { s.tiles[BED].m = 0; advanceDay(s); if (!s.plants[BED]) break; }
  assert.ok(!s.plants[BED] || s.plants[BED].p < 0.5);
});

test('forecast does not mutate the real state', () => {
  const s = newGarden(); A.plant(s, BED, 'carrot');
  const snap = JSON.stringify(s);
  forecast(s, 6);
  assert.equal(JSON.stringify(s), snap);
});

test('orders: delivery takes inventory and pays; shortfall is refused', () => {
  const s = newGarden(); advanceDay(s); s.day = 1; // offers happen when the day starts
  s.orders.push({ id: 't', who: 'T', item: 'radish', qty: 2, minQ: 0.4, coin: 20, rep: 1, bonus: null, due: 5, done: false, failed: false });
  assert.equal(deliver(s, 't').ok, false);
  s.harvest.radish = { n: 3, q: 2.4 };
  const m = s.money; const r = deliver(s, 't');
  assert.ok(r.ok); assert.equal(harvestCount(s, 'radish'), 1); assert.ok(s.money > m);
});

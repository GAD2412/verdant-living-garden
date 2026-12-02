import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../game/js/sim/game.js';
import { soakNight, rootDraw } from '../game/js/sim/growth.js';
import { PLOT_TILES } from '../game/js/sim/layout.js';

const bed = (s) => { const i = PLOT_TILES.find((k) => s.tiles[k]?.prep); return i; };

test('soaking moves water between layers without creating it', () => {
  const s = newGame(3), i = bed(s), t = s.tiles[i];
  t.m = 0.9; t.d = 0.2; t.mulch = 1;
  soakNight(s, {});
  assert.ok(t.d > 0.2 && t.m < 0.9, 'surface water soaked in');
  const lost = 1.1 - (t.m + t.d);
  assert.ok(lost > 0 && lost < 0.2, 'only drainage and deep evaporation leave the soil');
});

test('deep roots draw from the deep layer, shallow roots barely', () => {
  const s = newGame(3), i = bed(s);
  const draw = (sp) => { s.plants[i] = { sp, p: 0.3, health: 1, age: 1 }; const t = s.tiles[i]; t.m = 0.1; t.d = 0.8; const before = t.m + t.d; const pull = rootDraw(s, i); assert.ok(Math.abs(t.m + t.d - before) < 1e-9); return pull; };
  assert.ok(draw('sunflower') > 2 * draw('lettuce'));
});

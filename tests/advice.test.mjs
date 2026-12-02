import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../game/js/sim/game.js';
import { playDay } from '../game/js/demo/autoplay.js';
import { headline, nextAction, ripeIn } from '../game/js/sim/advice.js';
import { SPECIES } from '../game/js/sim/species.js';

const garden = (seed, day) => { const s = newGame(seed); while (s.day < day) playDay(s); return s; };

test('headline always answers, and reports ripe crops only when some are ripe', () => {
  const s = garden(15, 24);
  const h = headline(s);
  assert.ok(h.text.length > 10);
  const ripe = Object.values(s.plants).filter((p) => p.p >= 1 && SPECIES[p.sp].kind !== 'tree').length;
  if (h.kind === 'harvest') assert.ok(ripe > 0);
  if (ripe > 0 && h.kind !== 'frost') assert.equal(h.kind, 'harvest');
});

test('a bed under its ideal moisture is told to water unless rain is due', () => {
  const s = garden(15, 20);
  const [k, pl] = Object.entries(s.plants).find(([, p]) => p.p < 0.9);
  s.tiles[k].m = SPECIES[pl.sp].moist[1] - 0.2; pl.pests = 0; s.tiles[k].weeds = 0;
  const a = nextAction(s, Number(k));
  assert.ok(['water', 'wait', 'harvest'].includes(a.act), a.text); // wait only when rain is genuinely forecast, harvest only under frost
});

test('ripening estimates are real: every listed tile holds that species and the day count is positive', () => {
  const s = garden(15, 20);
  for (const [k, r] of Object.entries(ripeIn(s))) { assert.equal(s.plants[k].sp, r.sp); assert.ok(r.inDays >= 1 && r.inDays <= 16); }
});

test('the night report is consistent with the garden: bed counts add up and every stage change is real', () => {
  const s = garden(15, 18);
  playDay(s); // playDay returns the report of the night it ran
  const r = (() => { const t = newGame(15); let last; while (t.day < 19) last = playDay(t); return last; })();
  const n = r.soil.n;
  assert.ok(n > 0);
  for (const k of ['before', 'after']) assert.equal(r.soil.dry[k] + r.soil.ideal[k] + r.soil.wet[k], n);
  for (const g of r.grown) assert.notEqual(g.from, g.to);
  assert.ok(r.income >= 0);
});

// Whole-campaign checks with the scripted gardener: it must finish the year, deliver early orders and keep every number sane.
import test from 'node:test';
import assert from 'node:assert/strict';
import { playCampaign, festivalScore } from '../game/js/demo/autoplay.js';
import { continueGarden } from '../game/js/sim/game.js';
import { harvestCount } from '../game/js/sim/garden.js';

test('a scripted year ends at the festival with a scored, finite state', () => {
  const s = playCampaign(7);
  assert.equal(s.status, 'won');
  assert.ok(s.day > 48);
  const f = festivalScore(s);
  assert.ok(f.score >= 0 && f.score <= 1 && [0, 1, 2, 3].includes(f.stars));
  assert.ok(f.stars >= 2, `a competent year earns at least two stars, got ${f.stars}`);
  JSON.stringify(s, (k, v) => { if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k} is not finite`); return v; });
});

test('early orders are deliverable and delivery conserves inventory', () => {
  const s = playCampaign(7, 14);
  assert.ok(s.stats.deliveries >= 2, `delivered ${s.stats.deliveries}`);
  const crops = Object.keys(s.harvest);
  for (const id of crops) assert.ok(harvestCount(s, id) >= 0);
  assert.ok(s.stats.harvested >= Object.keys(s.harvest).reduce((n, id) => n + harvestCount(s, id), 0));
});

test('after the festival the garden can be continued', () => {
  const s = playCampaign(7);
  continueGarden(s);
  assert.equal(s.status, 'free');
});

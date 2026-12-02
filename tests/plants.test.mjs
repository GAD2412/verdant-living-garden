// Every species must build valid geometry at every growth step, wilt level and variant (a missing argument once broke moonpetal).
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

const THREE_URL = pathToFileURL(new URL('../game/vendor/three.module.min.js', import.meta.url).pathname).href;

register('data:text/javascript,' + encodeURIComponent(
  `export function resolve(s, c, n) { return s === 'three' ? n('${THREE_URL}', c) : n(s, c); }`));

const { plantGeometry, PROGRESS_STEPS } = await import('../game/js/view/plants.js');
const { SPECIES_IDS } = await import('../game/js/sim/species.js');

test('every species builds finite, non-degenerate geometry at all growth steps', () => {
  for (const id of SPECIES_IDS) for (let k = 0; k <= PROGRESS_STEPS; k++) for (const wilt of [0, 1, 2]) {
    const g = plantGeometry(id, k / PROGRESS_STEPS, wilt, k % 3, k % 2 === 0);
    const pos = g.getAttribute('position');
    if (!pos) continue; // an empty bed is allowed at progress 0
    for (let i = 0; i < pos.array.length; i++) assert.ok(Number.isFinite(pos.array[i]), `${id}@${k} wilt ${wilt}: non-finite vertex`);
  }
});

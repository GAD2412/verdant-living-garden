// A manual-style playthrough with real keyboard and mouse: dig, sow radish, water it daily, adjust a gate, end days (night report each time),
// harvest it when ripe, deliver/see it in the basket. Offline (only localhost allowed). Prints PASS/FAIL per check.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('node', [join(root, 'serve.ts'), '--port', '8130'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const bad = [], net = [];
p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
p.on('pageerror', (e) => bad.push(e.message));
await p.route('**/*', (r) => { const h = new URL(r.request().url()).hostname; if (h === 'localhost') return r.continue(); net.push(r.request().url()); return r.abort(); });
const ok = (n, c, extra = '') => console.log(c ? 'PASS' : 'FAIL', n, extra);
await p.goto('http://localhost:8130/index.html?seed=3'); await p.waitForTimeout(2500);
const S = () => p.evaluate(() => { const s = window.__G.state; return { day: s.day, energy: s.energy, can: s.can.water, harvest: JSON.stringify(s.harvest), money: s.money, plants: Object.keys(s.plants).length, seeds: s.seeds.radish }; });
const screen = (x, y) => p.evaluate(async ([x, y]) => { const { heightOf } = await import('./js/sim/layout.js'); const G = window.__G, c = G.stage.camera; const v = new c.position.constructor(x + 0.5, heightOf(y) + 0.1, y + 0.5).project(c); const r = G.stage.renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, [x, y]);
const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.__G.control.busy(), null, { timeout: 25000 }).catch(() => {}); await p.waitForTimeout(300); };
const bed = await p.evaluate(async () => { const L = await import('./js/sim/layout.js'); const G = window.__G; const t = L.PLOT_TILES.find((i) => L.KIND[i] === 'p' && L.xyOf(i)[1] === 9 && !G.state.tiles[i].prep && L.xyOf(i)[0] > 8 && L.xyOf(i)[0] < 12); return L.xyOf(t); });
const click = async () => { await p.waitForTimeout(500); const [x, y] = await screen(...bed); await p.mouse.click(x, y); await idle(); };
const s0 = await S();
await p.keyboard.press('2'); await click(); ok('dig', (await S()).energy === s0.energy - 1);
await p.keyboard.press('Tab'); await p.keyboard.press('3'); await click(); const s2 = await S(); ok('sow radish', s2.plants === s0.plants + 1);
await p.keyboard.press('4'); await click(); ok('water (can -1)', (await S()).can === s0.can - 1);
// the crop card follows the worked bed and names the crop
ok('crop card shows the crop', await p.evaluate(() => /Radish|Carrot|Lettuce|Pea|Sunflower|Tulip/.test(document.getElementById('tip').textContent)));
ok('season strip has 12 days', await p.evaluate(() => document.querySelectorAll('#strip .sd').length === 12));
ok('order board present', await p.evaluate(() => document.getElementById('orders').textContent.length > 10));
ok('headline present', await p.evaluate(() => document.getElementById('objective').textContent.length > 10));
// irrigation view and a gate
await p.keyboard.press('g'); await p.waitForTimeout(500);
ok('irrigation legend shown', await p.evaluate(() => !document.getElementById('legend').hidden));
const gate = await p.evaluate(async () => { const L = await import('./js/sim/layout.js'); return L.GATES.find((g) => g.id === 'c'); });
await p.keyboard.press('1');
for (let k = 0; k < 4; k++) await p.keyboard.press('['); await p.waitForTimeout(1500); // zoom out so the gate sits in the open garden, clear of the panels
const [gx, gy] = await screen(gate.x, gate.y);
ok('gate is on the canvas, not under a panel', await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'stage', [gx, gy])); await p.mouse.move(gx, gy); await p.waitForTimeout(600);
ok('gate preview card', await p.evaluate(() => /Gate c/.test(document.getElementById('tip').textContent) && /Reservoir draw/.test(document.getElementById('tip').textContent)));
const g0 = await p.evaluate(() => window.__G.state.gates.c); await p.mouse.click(gx, gy); await idle();
ok('gate changed', (await p.evaluate(() => window.__G.state.gates.c)) !== g0);
await p.keyboard.press('g');
// days: water, end day, close the night report; harvest when ripe
let harvested = false;
for (let d = 0; d < 12 && !harvested; d++) {
  await p.keyboard.press('4'); await click();
  await p.keyboard.press('n'); await p.waitForTimeout(900);
  const rep = await p.evaluate(() => { const el = document.getElementById('sheet'); return !el.hidden && /ends/.test(el.textContent); });
  if (d === 0) ok('night report opens', rep);
  await p.evaluate(() => document.querySelector('#sheet [data-act="close"]')?.click()); await p.waitForTimeout(300);
  const ripe = await p.evaluate((bed) => { const s = window.__G.state; return Object.values(s.plants).some((pl) => pl.p >= 1); }, bed);
  if (ripe) {
    const before = await S();
    const info = await p.evaluate(async () => { const s = window.__G.state; const L = await import('./js/sim/layout.js'); const k = Object.keys(s.plants).find((i) => s.plants[i].p >= 1); return L.xyOf(+k); });
    await p.keyboard.press('5'); const [hx, hy] = await screen(...info); await p.mouse.click(hx, hy); await idle();
    const after = await S(); harvested = after.harvest !== before.harvest; ok('harvest adds to the basket', harvested, after.harvest);
  }
}
ok('reached day > 2', (await S()).day > 2);
ok('no console errors', bad.length === 0, bad.join(' | '));
ok('no network beyond localhost', net.length === 0, net.join(' | '));
await p.screenshot({ path: join(root, 'shots-raw', 'play-final.png') });
await b.close(); server.kill();

// Real browser playtest with keyboard and mouse, offline (only localhost allowed). Prints PASS/FAIL per check.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('node', [join(root, 'serve.ts'), '--port', '8125'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const bad = [];
p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
p.on('pageerror', (e) => bad.push(e.message));
await p.route('**/*', (r) => (new URL(r.request().url()).hostname === 'localhost' ? r.continue() : (bad.push('off-site ' + r.request().url()), r.abort())));
const ok = (name, c) => console.log(c ? 'PASS' : 'FAIL', name);
await p.goto('http://localhost:8125/index.html'); await p.waitForTimeout(2500);
const st = () => p.evaluate(() => { const s = window.__G.state; return { day: s.day, energy: s.energy, money: s.money, can: s.can.water, plants: Object.keys(s.plants).length, seeds: JSON.stringify(s.seeds), harvest: JSON.stringify(s.harvest), planted: s.stats?.planted }; });
const tileXY = (x, y) => p.evaluate(async ([x, y]) => { const { heightOf } = await import('./js/sim/layout.js'); const G = window.__G, st = G.stage, c = st.camera; const v = new (G.stage.camera.position.constructor)(x + 0.5, heightOf(y) + 0.1, y + 0.5).project(c); const r = st.renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, [x, y]);
const idle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.__G.control?.busy?.() && !window.__busy, null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(400); };
const click = async () => { await p.waitForTimeout(700); const [x, y] = await tileXY(...bed); await p.mouse.click(x, y); };
const s0 = await st();
// pick a bed near the start and dig, sow, water by mouse
const bed = await p.evaluate(async () => { const L = await import('./js/sim/layout.js'); const G = window.__G; const t = L.PLOT_TILES.find((i) => L.KIND[i] === 'p' && !G.state.plants[i] && !G.state.tiles[i].prep); return L.xyOf(t); });
await p.keyboard.press('2'); await click(); await idle();
const s1 = await st(); ok('dig spends energy once (' + s0.energy + '->' + s1.energy + ')', s0.energy - s1.energy === 1);
await p.keyboard.press('3'); await click(); await idle();
const s2 = await st(); ok('sow plants one seed', s2.plants === s0.plants + 1);
await p.keyboard.press('4'); await click(); await idle();
const s3 = await st(); ok('water uses 1 can unit', s2.can - s3.can === 1);
const moist = await p.evaluate(([x, y]) => { const G = window.__G; return G.state.tiles[y * 30 + x].m; }, bed); ok('soil moisture rose', moist > 0.05);
await p.screenshot({ path: join(root, 'shots-raw', 'play-water.png') });
// calendar, herbarium, market via keys
for (const [k, n] of [['c', 'calendar'], ['j', 'herbarium'], ['m', 'market']]) { await p.keyboard.press(k); await p.waitForTimeout(400); ok(n + ' sheet opens', await p.evaluate(() => !document.getElementById('sheet').hidden)); await p.keyboard.press('Escape'); }
// end a day, then hire helper (give coins through the real buy path is not allowed: check the button exists)
await p.keyboard.press('n'); await p.waitForTimeout(1200);
await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /continue|close|ok|start/i.test(x.textContent)); b?.click(); });
await p.waitForTimeout(500);
ok('day advanced', (await st()).day === 2);
console.log('errors:', bad.length ? bad.join(' | ') : 'none');
await b.close(); server.kill();

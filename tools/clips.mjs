// Plays each gardening action in the real game and saves a frame mid-motion: node tools/clips.mjs
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('..', import.meta.url));
const sv = spawn('node', [join(root, 'serve.ts'), '--port', '8128'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); const bad = [];
p.on('pageerror', (e) => bad.push(e.message));
await p.goto('http://localhost:8128/index.html?shot=garden&seed=26'); await p.waitForFunction(() => window.__shotReady === true, null, { timeout: 60000 });
await p.evaluate(() => { window.__G.frozen = false; });
for (const [clip, tool] of [['prepare', 'prepare'], ['plant', 'plant'], ['weed', 'weed'], ['harvest', 'harvest']]) {
  await p.evaluate(async ([clip, tool]) => { const G = window.__G, { startClip, setTool } = await import('./js/view/gardener.js'); setTool(G.gardener, tool); startClip(G.gardener, clip, 2.0); }, [clip, tool]);
  await p.waitForTimeout(700);
  await p.screenshot({ path: join(root, 'shots-raw', `clip-${clip}.png`), clip: { x: 440, y: 100, width: 480, height: 400 } });
}
console.log(bad.join('|') || 'clean'); await b.close(); sv.kill();

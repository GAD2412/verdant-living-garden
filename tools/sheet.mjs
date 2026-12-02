// Open a journal sheet on a real autoplay state and screenshot it: node tools/sheet.mjs <sheet> <seed> <day> <out>
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const [sheet, seed, day, out] = process.argv.slice(2);
const root = fileURLToPath(new URL('..', import.meta.url));
const sv = spawn('node', [join(root, 'serve.ts'), '--port', '8127'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); const bad = [];
p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
await p.goto(`http://localhost:8127/index.html?seed=${seed}`); await p.waitForTimeout(2000);
await p.evaluate(async ([sheet, seed, day]) => { const G = window.__G; const { newGame } = await import('./js/sim/game.js'); const { playDay } = await import('./js/demo/autoplay.js'); const s = newGame(+seed); let last; while (s.day < +day) last = playDay(s); G.state = s; G.changed(); G.ui.openSheet(sheet, sheet === 'day' ? last : undefined); }, [sheet, seed, day]);
await p.waitForTimeout(1200);
await p.screenshot({ path: join(root, 'shots-raw', out) });
console.log(bad.join('|') || 'clean'); await b.close(); sv.kill();

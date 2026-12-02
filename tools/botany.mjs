// Botanical QA sheet from the real plant models: species as rows, growth stages as columns -> shots-raw/botany.png
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn('node', [join(root, 'serve.ts'), '--port', '8124'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 1500, height: 1500 } });
await p.goto('http://localhost:8124/index.html'); await p.waitForTimeout(2500);
await p.evaluate(async () => {
  const G = window.__G, { SPECIES } = await import('./js/sim/species.js'), { produce, seedPacket } = await import('./js/ui/itemIcons.js');
  const stages = [0.1, 0.25, 0.45, 0.65, 0.85, 1];
  const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;background:#cfe0b0;z-index:99;overflow:auto;padding:4px';
  d.innerHTML = '<table style="border-spacing:2px">' + Object.keys(SPECIES).map((id) => `<tr><td style="font:12px sans-serif;width:70px">${id}</td><td><img width=50 src="${seedPacket(id)}"></td><td><img width=50 src="${produce(id)}"></td>` + stages.map((s) => `<td><img width=150 height=150 src="${G.portraits.portrait(id, s)}"></td>`).join('') + '</tr>').join('') + '</table>';
  document.body.append(d);
});
await p.waitForTimeout(500);
await p.screenshot({ path: join(root, 'shots-raw', process.argv[2] ?? 'botany.png'), fullPage: true });
await b.close(); server.kill();

// Capture the real screenshots: `node tools/shots.mjs [--out dir] [name-prefix ...]` reads shots.json, opens each
// ?shot= scene in Chrome (offline: only localhost allowed), waits for window.__shotReady, saves a 1280x800 JPEG.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const oi = args.indexOf('--out');
const outDir = oi >= 0 ? args.splice(oi, 2)[1] : join(root, 'shots-raw');
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8')).filter((s) => !args.length || args.some((a) => s.name.startsWith(a)));
mkdirSync(outDir, { recursive: true });
const port = 8123;
const server = spawn('node', [join(root, 'serve.ts'), '--port', String(port)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  for (const { name, query } of shots) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const problems = [];
    page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    await page.route('**/*', (r) => (new URL(r.request().url()).hostname === 'localhost' ? r.continue() : (problems.push(`off-site: ${r.request().url()}`), r.abort())));
    await page.goto(`http://localhost:${port}/index.html${query}`);
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 60000 });
    const file = join(outDir, name);
    // the bounty caps a screenshot at 256 KiB: lower the JPEG quality until it fits
    for (let q = 88; q >= 60; q -= 4) { await page.screenshot({ path: file, type: 'jpeg', quality: q }); if (statSync(file).size <= 250 * 1024) break; }
    console.log(name, Math.round(statSync(file).size / 1024) + ' KiB', problems.length ? problems.join(' | ') : 'clean');
    await page.close();
  }
} finally { await browser.close(); server.kill(); }

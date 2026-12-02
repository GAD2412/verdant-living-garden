// VERDANT entry point (Node 22, standard library only). It hands the game in: game/ and screenshots/ are copied to the
// output directory and the vendored make.fun library writes dossier.json, the summary the judge reads.
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts      (the grader's output directory is /output)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own limits for this bounty: at most 4 screenshots of 256 KiB, 993 game files, 48 MiB of game files.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  mkdirSync(join(out, name), { recursive: true });
  if (existsSync(join(root, name))) cpSync(join(root, name), join(out, name), { recursive: true });
}

copyTree('game');
copyTree('screenshots');

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}

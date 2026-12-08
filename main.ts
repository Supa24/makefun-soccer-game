// Turf Clash 5v5 — make.fun hand-in program (Node 22, standard library only).
//
// The game itself is the static site in game/ (open game/index.html in a
// browser, no build step, no network). This program hands the entry in: it
// copies game/ and screenshots/ from beside this file into the output
// directory and writes dossier.json there with buildDossier from the
// vendored make.fun library.
//
// The output directory is /output inside the grader; anywhere else, set
// MAKEFUN_OUTPUT_DIR. This file always resolves its own folder from its own
// URL, never from the process working directory, so it can be run from
// anywhere:
//   MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Copy the two payload folders next to this file into the output directory.
mkdirSync(outputDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The competition's dossier caps: the judge's summary may hold at most
// 160 KiB of text, 4 screenshots of at most 256 KiB each, and game/ may hold
// at most 993 entries / 48 MiB with no single path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`main.ts: Turf Clash 5v5 handed in to ${outputDir} (dossier.json, ${dossier.length} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // The grader does not show us its run output, so this message matters most
  // on a local run: say plainly why the dossier was refused and fail.
  console.error(`main.ts: dossier refused: ${err.message}`);
  process.exitCode = 1;
}

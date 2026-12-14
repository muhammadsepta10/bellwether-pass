// Bellwether Pass hand-in (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file into the output directory and writes
// dossier.json with make.fun's vendored library. No network, no working-directory reads:
// every path is built from import.meta.url. Locally: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Replace one directory of the output with a fresh copy of the same directory beside main.ts. */
function copyFolder(name: string): void {
  const from = join(here, name);
  const to = join(out, name);
  rmSync(to, { recursive: true, force: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
  else mkdirSync(to, { recursive: true });
}

/**
 * The game must run offline from game/: every <script src> and <link href> in index.html has to be a relative
 * path to a file that exists, never a URL. Returns one line per problem (empty when the page is self-contained).
 */
function offlineProblems(): string[] {
  const html = readFileSync(join(here, 'game', 'index.html'), 'utf8');
  const problems: string[] = [];
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const ref = m[1]!;
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref) && !ref.startsWith('data:')) problems.push(`index.html loads ${ref} over the network`);
    else if (!ref.startsWith('data:') && !existsSync(join(here, 'game', ref))) problems.push(`index.html names ${ref}, which is not a file under game/`);
  }
  return problems;
}

mkdirSync(out, { recursive: true });
copyFolder('game');
copyFolder('screenshots');

const problems = offlineProblems();
if (problems.length > 0) {
  for (const p of problems) console.error(`main.ts: ${p}`);
  process.exitCode = 1;
} else {
  try {
    const dossier = buildDossier(out, caps);
    // Both grader runs must write the same bytes: build it twice here and refuse to hand in anything unstable.
    if (Buffer.compare(Buffer.from(dossier), Buffer.from(buildDossier(out, caps))) !== 0) throw new Error('dossier is not deterministic');
    writeFileSync(join(out, 'dossier.json'), dossier);
    console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${dossier.length} bytes)`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: buildDossier refused the entry: ${err.message}`);
    process.exitCode = 1;
  }
}

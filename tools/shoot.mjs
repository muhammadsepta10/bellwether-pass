// Takes the store screenshots with headless Chrome from game/index.html over file:// (the same way a player
// double-clicks it). The page is laid out at 1600x1000 and captured at 0.8x, so images are 1280x800 (the
// bounty's long-side cap) as JPEG under 256 KiB. usage: node tools/shoot.mjs [name-filter]   (macOS: uses sips)
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const only = process.argv[2];
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
const tmp = join(root, 'out', 'shots');
mkdirSync(tmp, { recursive: true });
mkdirSync(join(root, 'screenshots'), { recursive: true });

for (const s of shots) {
  if (only && !s.name.includes(only)) continue;
  const png = join(tmp, s.name.replace(/\.\w+$/, '.png'));
  const url = 'file://' + join(root, 'game', 'index.html') + s.query;
  const r = spawnSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=1600,1000', '--force-device-scale-factor=0.8', '--virtual-time-budget=1500', '--enable-logging=stderr', '--v=0', `--screenshot=${png}`, url], { encoding: 'utf8' });
  for (const line of (r.stderr ?? '').split('\n')) if (/CONSOLE|Uncaught|SyntaxError/.test(line)) console.log('  page:', line.slice(0, 300));
  if (!existsSync(png)) { console.error('no screenshot for', s.name); process.exitCode = 1; continue; }
  const out = join(root, 'screenshots', s.name);
  if (s.name.endsWith('.jpg')) { execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '66', png, '--out', out], { stdio: 'ignore' }); }
  else execFileSync('cp', [png, out]);
  console.log(s.name, statSync(out).size, 'bytes');
}
rmSync(tmp, { recursive: true, force: true });

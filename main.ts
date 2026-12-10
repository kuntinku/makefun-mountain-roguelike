// main.ts — the entrypoint that hands the game in. It copies this repo's game/
// and screenshots/ into the output directory (or $MAKEFUN_OUTPUT_DIR, which
// stands in for /output outside the grader) and writes out/dossier.json with
// the kit's library, vendor/makefun-game.ts, which is used exactly as shipped.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// When the library refuses the entry, this prints every reason it can find
// itself (the library stops at the first one) and exits non-zero, so the
// problem is fixed locally instead of at submission time.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, from the kit's reference: only text_max_bytes shapes
// the dossier's bytes; the rest refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Every file under a directory, as paths relative to it (directories included). */
function walkTree(root: string, rel = ''): { path: string; isDir: boolean; bytes: number }[] {
  const found: { path: string; isDir: boolean; bytes: number }[] = [];
  for (const entry of readdirSync(join(root, rel), { withFileTypes: true })) {
    const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
    if (entry.isDirectory()) {
      found.push({ path, isDir: true, bytes: 0 });
      found.push(...walkTree(root, path));
    } else if (entry.isFile()) {
      found.push({ path, isDir: false, bytes: lstatSync(join(root, path)).size });
    } else {
      found.push({ path, isDir: false, bytes: -1 });
    }
  }
  return found;
}

function isPngOrJpeg(file: string): boolean {
  const head = readFileSync(file).subarray(0, 8);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return head.equals(png) || (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff);
}

/**
 * The checks the library would make of the copied output, listed in full:
 * game/ present with an index.html under its size cap, the file count and
 * total bytes under their caps, no over-long paths or special files, and
 * screenshots/ holding 1–4 whole PNG/JPEG files under their size cap.
 */
function problemsIn(out: string): string[] {
  const problems: string[] = [];
  const pretty = (n: number): string => n.toLocaleString('en-US');
  const gameDir = join(out, 'game');
  const game = existsSync(gameDir) ? walkTree(gameDir) : null;
  if (game === null) {
    problems.push('dossier: game/ is missing or not a directory');
  } else {
    if (game.length > caps.game_max_files) {
      problems.push(`dossier cap: game/ has ${pretty(game.length)} files and directories (max ${pretty(caps.game_max_files)})`);
    }
    const total = game.filter((f) => !f.isDir && f.bytes >= 0).reduce((sum, f) => sum + f.bytes, 0);
    if (total > caps.game_max_bytes) {
      problems.push(`dossier cap: game/'s files come to ${pretty(total)} bytes (max ${pretty(caps.game_max_bytes)})`);
    }
    for (const entry of game) {
      if (Buffer.byteLength(entry.path) > GAME_PATH_MAX_BYTES) {
        problems.push(`dossier cap: game/${entry.path} is a path over ${pretty(GAME_PATH_MAX_BYTES)} bytes`);
      }
      if (entry.bytes === -1) problems.push(`dossier: game/${entry.path} is a symbolic link or special file`);
    }
    const index = game.find((f) => f.path === 'index.html');
    if (index === undefined) problems.push('dossier: game/index.html is missing');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      problems.push(`dossier cap: game/index.html is ${pretty(index.bytes)} bytes (max ${pretty(INDEX_HTML_MAX_BYTES)})`);
    }
  }
  const shotsDir = join(out, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) {
      problems.push(`dossier cap: screenshots/ has ${shots.length} files (max ${maxShots}): ${shots.join(', ')}`);
    }
    for (const name of shots) {
      const file = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      if (lstatSync(file).size > maxShotBytes) {
        problems.push(`dossier cap: screenshots/${name} is ${pretty(lstatSync(file).size)} bytes (max ${pretty(maxShotBytes)})`);
      }
      if (!isPngOrJpeg(file)) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return problems;
}

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log(`dossier written to ${join(outDir, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const problems = problemsIn(outDir);
  const lines = problems.length > 0
    ? problems
    : [`main.ts: no dossier.json written: ${err.message}`];
  console.error(`main.ts: no dossier.json written: buildDossier refuses this entry (${lines.length} ${lines.length === 1 ? 'reason' : 'reasons'}):`);
  for (const line of lines) console.error(`  ${line}`);
  console.error(`(buildDossier stopped at the first it met: ${err.message})`);
  process.exitCode = 1;
}

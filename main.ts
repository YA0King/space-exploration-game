// GRAVITY CHART — entry point for the make.fun scorer.
//
// The scorer runs `node /bot/main.ts` with the repository read-only at /bot,
// the working directory at /, and an empty writable directory at /output.
// This program copies the playable game (game/) and its renders
// (screenshots/) into the output directory, then writes /output/dossier.json
// with the vendored library, so the scorer can check the dossier it writes
// itself against the one handed in. It is deterministic: same repository,
// same bytes out. No network, no clock, no randomness.
//
// Locally, set MAKEFUN_OUTPUT_DIR to aim the output somewhere else.

import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// The scorer's caps, from the bounty's gate: only text_max_bytes shapes the
// dossier's bytes; the rest refuse an entry the scorer would refuse.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const FILE_MODE = 0o644;
const DIR_MODE = 0o755;

// The repository root is the directory this file lives in. The working
// directory is / when the scorer runs it, so a relative path would be wrong.
const REPO_DIR = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Make a directory (and its parents) with the output mode. */
function makeDir(dir: string): void {
  mkdirSync(dir, { recursive: true, mode: DIR_MODE });
  chmodSync(dir, DIR_MODE);
}

/**
 * Copy a tree of regular files and directories, entries in sorted order so
 * the copy is deterministic. Anything that is not a file or a directory (a
 * symbolic link, a device, a socket) is refused: the dossier builder would
 * refuse it too, and silently skipping it would hide a broken entry.
 */
function copyTree(from: string, to: string): void {
  makeDir(to);
  const entries = readdirSync(from, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      copyTree(src, dst);
    } else if (entry.isFile()) {
      copyFileSync(src, dst);
      chmodSync(dst, FILE_MODE);
    } else {
      throw new Error(`copy: ${src}: not a regular file or directory`);
    }
  }
}

function main(): void {
  const gameSrc = join(REPO_DIR, 'game');
  const shotsSrc = join(REPO_DIR, 'screenshots');
  if (!existsSync(gameSrc) || !statSync(gameSrc).isDirectory()) {
    throw new Error('copy: game/ is missing: the entry is a playable game, its index.html at game/');
  }
  if (!existsSync(shotsSrc) || !statSync(shotsSrc).isDirectory()) {
    throw new Error('copy: screenshots/ is missing: the entry hands in 3 or 4 renders of its game');
  }

  // Start from a clean output: a stale game/, screenshots/ or dossier.json
  // from an earlier run would make the dossier describe files that are not
  // this entry's. Anything else in the output directory is left alone.
  // NOTE: /output itself is a mount the grader owns (mode 0777, root) and
  // this program runs as uid 65534, so only create it if missing — never
  // chmod it: chmod by a non-owner fails EPERM and kills the run. The
  // directories this program creates inside /output are its own and are
  // still chmodded 0755 by copyTree.
  mkdirSync(OUT_DIR, { recursive: true });
  for (const name of ['game', 'screenshots', 'dossier.json']) {
    const target = join(OUT_DIR, name);
    if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  }

  copyTree(gameSrc, join(OUT_DIR, 'game'));
  copyTree(shotsSrc, join(OUT_DIR, 'screenshots'));

  const dossier = buildDossier(OUT_DIR, CAPS);
  const dossierPath = join(OUT_DIR, 'dossier.json');
  writeFileSync(dossierPath, dossier, { mode: FILE_MODE });
  chmodSync(dossierPath, FILE_MODE);
  // A read of the file back proves the write landed; lstatSync throws if not.
  lstatSync(dossierPath);
  console.log(`wrote ${dossierPath} (${dossier.length} bytes)`);
}

try {
  main();
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
  } else {
    console.error(`failed: ${(err as Error).message}`);
  }
  process.exit(1);
}

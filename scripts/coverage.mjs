// The suite under Node's own coverage, held to the thresholds below: as one run, or in parts on several computers that are put together again.
//
// Usage: node scripts/coverage.mjs                         the whole suite, then the thresholds
//        node scripts/coverage.mjs part <k>/<n> <folder>   the k-th of n parts of the suite; what V8 counted in dist/ goes to the folder
//        node scripts/coverage.mjs whole <folder>...       the thresholds, over the folders of all parts
//
// Putting together is Node's own work: `whole` starts one test under coverage, which lays the files of the parts where Node collects those of its test processes (scripts/coverage-parts.mjs), so the figures come out as one run would give them. The checkout must stand at the same path in every part, since V8 names a file by its address.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LIMITS = ['--test-coverage-lines=98', '--test-coverage-branches=92', '--test-coverage-functions=97'];
const COVERED = ['--test', '--experimental-test-coverage', '--test-coverage-include=dist/**', ...LIMITS];

const run = (args, more = {}) => {
  // With this variable of a test around it Node runs nothing and ends green.
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  const r = spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit', env: { ...env, ...more } });
  return r.status ?? 1;
};

function part(which, folder) {
  if (!/^[1-9]\d*\/[1-9]\d*$/.test(which ?? '') || folder === undefined) return usage();
  const raw = mkdtempSync(path.join(tmpdir(), 'runes-coverage-'));
  try {
    const code = run(['scripts/test.mjs', `--test-shard=${which}`], { NODE_V8_COVERAGE: raw });
    mkdirSync(folder, { recursive: true });
    const dist = pathToFileURL(path.join(ROOT, 'dist')).href;
    let kept = 0;
    for (const name of readdirSync(raw)) {
      const { result, timestamp } = JSON.parse(readFileSync(path.join(raw, name), 'utf8'));
      const ours = result.filter((r) => r.url.startsWith(`${dist}/`));
      if (ours.length === 0) continue;
      writeFileSync(path.join(folder, name), JSON.stringify({ result: ours, timestamp }));
      kept++;
    }
    console.log(`coverage part ${which}: ${kept} processes ran files of dist/`);
    return code;
  } finally {
    rmSync(raw, { recursive: true, force: true });
  }
}

function usage() {
  console.error('usage: node scripts/coverage.mjs [part <k>/<n> <folder> | whole <folder>...]');
  return 2;
}

const [command, ...rest] = process.argv.slice(2);
if (command === undefined) process.exitCode = run([...COVERED, 'test/**/*.test.mjs']);
else if (command === 'part') process.exitCode = part(...rest);
else if (command === 'whole' && rest.length > 0) process.exitCode = run([...COVERED, 'scripts/coverage-parts.mjs'], { RUNES_COVERAGE_PARTS: JSON.stringify(rest.map((f) => path.resolve(f))) });
else process.exitCode = usage();

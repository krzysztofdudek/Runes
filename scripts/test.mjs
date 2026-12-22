// Runs the suite on every core, the files that took longest the last time first, and ends by naming the five longest. The times are kept in node_modules/.cache, so nobody lists the files by hand.
// The options after `npm test --` (a shard, a reporter, a file) arrive here as arguments, and then node runs the suite itself, in name order: they go ahead of the file pattern, because node ignores an option written after a file name.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { run } from 'node:test';
import { spec, tap } from 'node:test/reporters';
import { longestFirst } from './test-order.mjs';

const TIMES = 'node_modules/.cache/runes/test-times.json';
const cores = availableParallelism();
const options = process.argv.slice(2);

if (options.length > 0) {
  const result = spawnSync(process.execPath, ['--test', `--test-concurrency=${cores}`, ...options, 'test/**/*.test.mjs'], { stdio: 'inherit' });
  process.exit(result.status ?? 1);
}

const files = readdirSync('test', { recursive: true }).map((file) => `test/${file.split(path.sep).join('/')}`).filter((file) => file.endsWith('.test.mjs'));
let times = {};
try {
  times = JSON.parse(readFileSync(TIMES, 'utf8'));
} catch {
  // No run has left its times yet.
}

// Node reports each file as a test named by its path, once the file's process has ended. The `file` of every other test is where it was declared, which for a test declared through a helper is the helper.
const took = {};
const stream = run({ files: longestFirst(files, times), concurrency: cores });
stream.on('test:complete', ({ nesting, name, details }) => {
  const file = path.relative('.', path.resolve(name)).split(path.sep).join('/');
  if (nesting === 0 && files.includes(file)) took[file] = details.duration_ms;
});
stream.on('test:fail', ({ todo }) => {
  if (todo === undefined || todo === false) process.exitCode = 1;
});
const report = stream.compose(process.stdout.isTTY || Number(process.versions.node.split('.')[0]) >= 23 ? spec : tap);
report.pipe(process.stdout, { end: false });
report.on('end', () => {
  try {
    mkdirSync(path.dirname(TIMES), { recursive: true });
    writeFileSync(TIMES, JSON.stringify(took));
  } catch {
    // A checkout that cannot be written to is run in the order of an unknown one.
  }
  const longest = Object.entries(took).sort((a, b) => b[1] - a[1]).slice(0, 5);
  console.log(`\nThe five longest files:\n${longest.map(([file, ms]) => `${(ms / 1000).toFixed(1).padStart(7)} s  ${file}`).join('\n')}`);
});

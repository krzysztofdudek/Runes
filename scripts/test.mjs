// Runs the suite on every core, the files that took longest the last time first, and ends by naming the five longest. The times are kept in node_modules/.cache, so nobody lists the files by hand.
// `npm test -- --test-shard=<k>/<n>` runs the k-th of n parts the same way. Which files a part holds never depends on the recorded times, because the parts run on computers with different ones and must hold every file together.
// Any other options after `npm test --` (a reporter, a file) arrive here as arguments, and then node runs the suite itself, in name order: they go ahead of the file pattern, because node ignores an option written after a file name.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { run } from 'node:test';
import { spec, tap } from 'node:test/reporters';
import { longestFirst, partOf } from './test-order.mjs';

const TIMES = 'node_modules/.cache/runes/test-times.json';
const cores = availableParallelism();
// Far above what the whole suite takes on a loaded computer: it ends a run that would never end, and decides nothing else. A test's own timeout would not do that, since what the test left running keeps its file's process alive.
const HUNG_MS = Number(process.env.RUNES_TEST_HUNG_MS) || 60 * 60_000;
const options = process.argv.slice(2);
const part = options.length === 1 ? /^--test-shard=([1-9]\d*)\/([1-9]\d*)$/.exec(options[0]) : null;

if (options.length > 0 && part === null) {
  const result = spawnSync(process.execPath, ['--test', `--test-concurrency=${cores}`, ...options, 'test/**/*.test.mjs'], { stdio: 'inherit', timeout: HUNG_MS });
  process.exit(result.status ?? 1);
}

const all = readdirSync('test', { recursive: true }).map((file) => `test/${file.split(path.sep).join('/')}`).filter((file) => file.endsWith('.test.mjs'));
const files = part === null ? all : partOf(all, Number(part[1]), Number(part[2]));
let times = {};
try {
  times = JSON.parse(readFileSync(TIMES, 'utf8')) ?? {};
} catch {
  // No run has left its times yet.
}

const hung = AbortSignal.timeout(HUNG_MS);
hung.addEventListener('abort', () => {
  process.exitCode = 1;
  console.error(`The suite did not end. Unfinished: ${files.filter((file) => took[file] === undefined).join(', ')}`);
});

// Node reports each file as a test named by its path, once the file's process has ended. The `file` of every other test is where it was declared, which for a test declared through a helper is the helper.
const took = {};
const listed = (name) => {
  const file = path.relative('.', path.resolve(name)).split(path.sep).join('/');
  return files.includes(file) ? file : undefined;
};
const empty = (file) => {
  process.exitCode = 1;
  console.error(`No test in ${file}.`);
};
const stream = run({ files: longestFirst(files, times), concurrency: cores, signal: hung });
stream.on('test:complete', ({ nesting, name, details }) => {
  const file = listed(name);
  if (nesting === 0 && file !== undefined) took[file] = details.duration_ms;
});
// Node passes a file that declares no test as one test of its own, named by its path, and a file of empty suites with a summary of no tests.
stream.on('test:pass', ({ nesting, name }) => {
  if (nesting === 0 && listed(name) !== undefined) empty(listed(name));
});
stream.on('test:summary', ({ file, counts }) => {
  if (file !== undefined && counts.tests === 0 && listed(file) !== undefined) empty(listed(file));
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

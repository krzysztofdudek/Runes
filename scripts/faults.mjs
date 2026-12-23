// Planted faults: breaks each condition a change added or changed, one at a time, and names the ones no test notices. A survivor is a finding for a person: a missing test, or a condition nobody needs.
//
// Usage: npm run faults -- [--base <commit>] [--part <k>/<n>] [--list] [--strict] [--jobs <n>] [--runes <dir>] [files of src/]
//   --base    what the change is compared with (default: where the branch left origin/main); the working tree counts, committed or not
//   --part    the k-th of n parts of the round, so several computers take one
//   --list    names the faults and runs nothing
//   --strict  exit 1 when a fault survives; without it survivors leave exit 0
//   --jobs    how many processes at a time (default: one for each core)
//   --runes   another checkout, installed and built, whose code and tests are taken
// Exit 2: the round could not be done (a test is red with no fault, nothing is built).
//
// The changed files of src/ are compiled once with every fault in them (faults-places.mjs) and given to Node in place of the files of dist/ (faults-hooks.mjs), so neither src/ nor dist/ is ever written. Each test file is loaded into one process (faults-host.mjs), where every test first runs with no fault and shows which places it reaches; a fault is then tried by the tests that reach it, the fastest first, in the same process. What none of them catches is tried again by all of them in a process of its own, because a value computed before the fault was switched on could hide it. A test file that cannot be hosted so runs whole, as `node --test` runs it. A fault over the limit of time or memory counts as caught.
import { fork, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { changedLines, plantFaults } from './faults-places.mjs';

const HOOKS = new URL('./faults-hooks.mjs', import.meta.url).href;
const HOST = fileURLToPath(new URL('./faults-host.mjs', import.meta.url));
/** A test slower than this waits for the second pass, where each fault has a process of its own anyway. */
const QUICK_MS = 300;
const HEAP_MIB = 1536;
const RSS_BYTES = 3 * 2 ** 30;
/** What loading a file or running one of its tests with no fault may take: it ends what would never end. */
const HOSTING_MS = 30 * 60_000;
/** The time a test may take with a fault on, by what it takes without: above the noise of a busy computer, and counted for each test alone, so a fault that never ends is not waited for as long as the whole file may take. */
const limitOf = (ms) => (Number(process.env.RUNES_FAULTS_LIMIT_MS) || 10_000) + 4 * ms;

class RoundError extends Error {}

function commandLine() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { base: { type: 'string' }, part: { type: 'string', default: '1/1' }, list: { type: 'boolean' }, strict: { type: 'boolean' }, jobs: { type: 'string' }, runes: { type: 'string' } },
  });
  const part = /^([1-9]\d*)\/([1-9]\d*)$/.exec(values.part);
  if (part === null || Number(part[1]) > Number(part[2])) throw new RoundError(`--part must be <k>/<n>, such as 1/4, not '${values.part}'`);
  const jobs = values.jobs === undefined ? availableParallelism() : Number(values.jobs);
  if (!Number.isInteger(jobs) || jobs < 1) throw new RoundError(`--jobs must be a number of processes, not '${values.jobs}'`);
  return { ...values, root: path.resolve(values.runes ?? fileURLToPath(new URL('..', import.meta.url))), part: Number(part[1]), parts: Number(part[2]), jobs, files: positionals };
}

function defaultBase(root) {
  const r = spawnSync('git', ['merge-base', 'origin/main', 'HEAD'], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) throw new RoundError('no origin/main to compare with: name the commit the change began at with --base');
  return r.stdout.trim();
}

const options = (() => {
  try {
    return commandLine();
  } catch (err) {
    console.error(`faults: ${err.message}`);
    return process.exit(2);
  }
})();
const { root } = options;
const scratch = mkdtempSync(path.join(tmpdir(), 'runes-planted-'));
const running = new Set();
const kill = (child) => {
  try {
    // A child leads a group of its own, with the programs its tests started.
    if (process.platform === 'win32') child.kill('SIGKILL');
    else process.kill(-child.pid, 'SIGKILL');
  } catch {
    // It has ended already.
  }
};
const clean = () => {
  for (const child of running) kill(child);
  rmSync(scratch, { recursive: true, force: true, maxRetries: 3 });
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { clean(); process.exit(130); });

const seconds = (from) => `${((performance.now() - from) / 1000).toFixed(0)} s`;
const label = (f) => `${f.file}:${f.line}  ${f.change}  |  ${f.was.length > 140 ? `${f.was.slice(0, 137)}...` : f.was}`;

let serial = 0;
/** The environment of a process of the round. Its temporary folder is the round's own, because a killed test leaves its files behind. */
function environment(log, fault) {
  const env = { ...process.env, RUNES_FAULTS: scratch, RUNES_FAULTS_LOG: log, TMPDIR: path.join(scratch, 'tmp'), NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import ${HOOKS} --max-old-space-size=${HEAP_MIB}`.trim() };
  delete env.NODE_TEST_CONTEXT;
  delete env.RUNES_FAULT;
  if (fault !== undefined) env.RUNES_FAULT = String(fault);
  return env;
}

/** Starts a host of one test file. `ask` gives the next message it sends, or how it ended: `late` past `ms`, `died` otherwise. */
function host(file, fault, fresh) {
  const log = path.join(scratch, `log-${serial++}`);
  const child = fork(HOST, [JSON.stringify({ file: path.join(root, file), log, memory: RSS_BYTES, fresh })], { cwd: root, env: environment(log, fault), stdio: ['ignore', 'ignore', 'ignore', 'ipc'], detached: process.platform !== 'win32' });
  running.add(child);
  let ended = false;
  let wake;
  const inbox = [];
  const put = (m) => { if (wake) { const w = wake; wake = undefined; w(m); } else inbox.push(m); };
  child.on('message', put);
  child.on('error', () => {});
  child.on('exit', () => { running.delete(child); ended = true; put({ died: true }); });
  return {
    kill: () => { kill(child); },
    get ended() { return ended; },
    async ask(message, ms) {
      if (message !== undefined) child.send(message, () => {});
      if (inbox.length > 0) return inbox.shift();
      let timer;
      const answer = await new Promise((resolve) => {
        wake = resolve;
        if (ms !== undefined) timer = setTimeout(() => { wake = undefined; resolve({ late: true }); }, ms);
      });
      clearTimeout(timer);
      if (answer.late) kill(child);
      return answer;
    },
    async end() {
      if (ended) return;
      child.send({}, () => {});
      const timer = setTimeout(() => kill(child), 10_000);
      await new Promise((resolve) => { if (ended) resolve(); else child.on('exit', resolve); });
      clearTimeout(timer);
    },
  };
}

/** Runs one test file whole, as `npm test` does. */
async function whole(file, fault, ms) {
  const log = path.join(scratch, `log-${serial++}`);
  const child = spawn(process.execPath, ['--test', file], { cwd: root, env: environment(log, fault), stdio: 'ignore', detached: process.platform !== 'win32' });
  running.add(child);
  let late = false;
  const timer = ms === undefined ? undefined : setTimeout(() => { late = true; kill(child); }, ms);
  const from = performance.now();
  const code = await new Promise((resolve) => { child.on('exit', resolve); child.on('error', () => resolve(1)); });
  clearTimeout(timer);
  running.delete(child);
  const reached = existsSync(log) ? [...new Set(readFileSync(log, 'utf8').split('\n').filter(Boolean).map(Number))] : [];
  return { green: code === 0 && !late, late, reached, ms: performance.now() - from };
}

/** Runs the tasks, `options.jobs` at a time, in their order. */
async function pool(tasks) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(options.jobs, tasks.length) }, async () => {
    while (next < tasks.length) await tasks[next++]();
  }));
}

async function round() {
  const from = performance.now();
  const base = options.base ?? defaultBase(root);
  let changed;
  try {
    changed = changedLines(root, base, options.files);
  } catch (err) {
    // A computer of the queue gets a snapshot of the files and none of the history.
    throw new RoundError(`${err.message}: the round needs the commit it compares with, so it runs in a checkout with its history, or on GitHub (npm run github -- faults)`);
  }
  const need = createRequire(path.join(root, 'package.json'));
  for (const what of ['node_modules/typescript6', 'dist', ...(options.list ? [] : ['.grammars'])]) if (!existsSync(path.join(root, what))) throw new RoundError(`${what} is missing: npm ci && npm run build && npm run grammars`);
  const ts = need('typescript6');
  const faults = [];
  const modules = {};
  for (const [file, lines] of changed) {
    const planted = plantFaults(ts, file, readFileSync(path.join(root, file), 'utf8'), lines, faults.length);
    if (planted.faults.length === 0) continue;
    faults.push(...planted.faults);
    const name = `module-${Object.keys(modules).length}.mjs`;
    writeFileSync(path.join(scratch, name), planted.text);
    modules[pathToFileURL(path.join(root, file.replace(/^src\//, 'dist/').replace(/\.mts$/, '.mjs'))).href] = name;
  }
  // Every n-th fault, so each part gets some of every file and the parts take about as long.
  const mine = faults.filter((f) => f.id % options.parts === options.part - 1);
  const share = options.parts > 1 ? `, part ${options.part}/${options.parts}: ${mine.length}` : '';
  console.log(`${faults.length} faults in ${Object.keys(modules).length} changed files since ${base.slice(0, 12)}${share}`);
  if (options.list) {
    for (const f of mine) console.log(label(f));
    return 0;
  }
  if (mine.length === 0) return 0;
  writeFileSync(path.join(scratch, 'modules.json'), JSON.stringify({ modules, count: faults.length }));
  mkdirSync(path.join(scratch, 'tmp'));

  let times = {};
  try {
    times = JSON.parse(readFileSync(path.join(root, 'node_modules/.cache/runes/test-times.json'), 'utf8')) ?? {};
  } catch {
    // No run of the suite has left its times yet.
  }
  // The tests named after a changed file come first, since they catch the most; the order decides the time alone.
  const stems = [...changed.keys()].map((f) => path.basename(f, '.mts'));
  const near = (file) => stems.some((s) => path.basename(file).startsWith(s));
  const files = readdirSync(path.join(root, 'test'), { recursive: true }).map((f) => `test/${f.split(path.sep).join('/')}`).filter((f) => f.endsWith('.test.mjs'))
    .sort((a, b) => near(b) - near(a) || (times[b] ?? Infinity) - (times[a] ?? Infinity) || (a < b ? -1 : 1));

  /** By fault: how it was caught, and which files reach it (`tests` of a hosted file, or the whole file). */
  const caught = new Map();
  const reaching = new Map(mine.map((f) => [f.id, []]));
  const busy = new Set();

  /** Tries each fault of one hosted file with its quick tests, in the process `h`. */
  const tryFile = async (file, load, loading, measured, h) => {
    const total = measured.reduce((sum, t) => sum + t.ms, 0);
    const here = new Map();
    for (const t of measured) for (const id of t.reached) {
      if (!reaching.has(id) || loading.has(id)) continue;
      if (!here.has(id)) here.set(id, []);
      here.get(id).push(t);
    }
    // What runs while the file loads has run before a fault can be switched on, so only the second pass can ask.
    const listed = (tests) => tests.map(({ index, ms }) => ({ index, ms }));
    for (const id of loading) reaching.get(id)?.push({ file, load, ms: total, tests: listed(measured) });
    for (const [id, tests] of here) {
      tests.sort((a, b) => a.ms - b.ms);
      reaching.get(id).push({ file, load, ms: tests.reduce((sum, t) => sum + t.ms, 0), tests: listed(tests) });
    }
    const left = [...here].map(([id, tests]) => [id, tests.filter((t) => t.again && t.ms < QUICK_MS)]).filter(([, tests]) => tests.length > 0);
    while (left.length > 0) {
      const at = left.findIndex(([id]) => !busy.has(id));
      if (at < 0) {
        await new Promise((resolve) => { setTimeout(resolve, 20); });
        continue;
      }
      const [[id, tests]] = left.splice(at, 1);
      if (caught.has(id)) continue;
      busy.add(id);
      if (h.ended) {
        h = host(file);
        await h.ask(undefined, HOSTING_MS);
      }
      const answer = await h.ask({ id, tests: tests.map((t) => t.index) }, limitOf(tests.reduce((sum, t) => sum + t.ms, 0)));
      if (answer.late) caught.set(id, { by: file, late: true });
      else if (answer.caught !== undefined && !answer.spoiled) caught.set(id, { by: `${file}: ${answer.caught}` });
      // A process that died or was left spoiled says nothing for sure: the second pass asks a fresh one.
      if (answer.spoiled) await h.end();
      busy.delete(id);
    }
    return h;
  };

  // Each file has one process, and a file whose tests take long gets more of them once no other file waits: they take its tests in turn, and the last to end tries the faults.
  const open = [];
  const measureFile = async (job) => {
    job.hosts++;
    const begun = performance.now();
    let h = host(job.file);
    const first = await h.ask(undefined, HOSTING_MS);
    job.load ??= performance.now() - begun;
    if (first.count === undefined) job.unhosted ??= first.unhosted ?? 'its process ended';
    job.count ??= first.count;
    while (job.unhosted === undefined && job.next < job.count) {
      const answer = await h.ask({ measured: job.next++ }, HOSTING_MS);
      if (answer.index === undefined) job.unhosted ??= answer.red ?? 'its process ended';
      else job.measured.push(answer);
    }
    if (--job.hosts === 0) {
      open.splice(open.indexOf(job), 1);
      if (job.unhosted === undefined) h = await tryFile(job.file, job.load, new Set(first.loading), job.measured, h);
      else {
        const run = await whole(job.file);
        if (!run.green) {
          const what = `${job.file} (${job.unhosted.split('\n')[0]})`;
          if (run.reached.some((id) => reaching.has(id))) throw new RoundError(`red with no fault planted, so the round says nothing: ${what}`);
          console.log(`red with no fault planted, and left out, since it reaches none of them: ${what}`);
        }
        for (const id of run.reached) reaching.get(id)?.push({ file: job.file, ms: run.ms });
      }
    }
    await h.end();
  };
  const waiting = files.map((file) => ({ file, hosts: 0, next: 0, measured: [] }));
  await Promise.all(Array.from({ length: options.jobs }, async () => {
    for (;;) {
      let job = waiting.shift();
      if (job === undefined) job = open.filter((j) => j.unhosted === undefined && j.count - j.next > j.hosts).sort((a, b) => b.count - b.next - (a.count - a.next))[0];
      else open.push(job);
      if (job !== undefined) await measureFile(job);
      else if (open.length === 0) return;
      else await new Promise((resolve) => { setTimeout(resolve, 100); });
    }
  }));
  console.log(`first pass, every test with no fault and the quick ones with each: ${caught.size} caught, ${seconds(from)}`);

  const again = performance.now();
  const tasks = mine.filter((f) => !caught.has(f.id)).flatMap((f) => reaching.get(f.id).map((where) => ({ id: f.id, ...where }))).sort((a, b) => a.ms - b.ms);
  /** The processes at work on each fault: once one catches it the others need not end. */
  const trying = new Map();
  const isCaught = (id, how) => {
    caught.set(id, how);
    for (const h of trying.get(id) ?? []) h.kill();
  };
  /** Runs the tests of one file in a process of their own, each within its own limit, up to the first red one. */
  const alone = async (file, id, load, tests) => {
    const h = host(file, id, tests.map((t) => t.index));
    if (!trying.has(id)) trying.set(id, new Set());
    trying.get(id).add(h);
    let answer = await h.ask(undefined, limitOf(load));
    while (answer.running !== undefined) answer = await h.ask(undefined, limitOf(tests[answer.running].ms));
    trying.get(id).delete(h);
    return answer;
  };
  await pool(tasks.map(({ id, file, load, ms, tests }) => async () => {
    if (caught.has(id)) return;
    if (tests === undefined) {
      const run = await whole(file, id, limitOf(ms));
      if (!run.green) isCaught(id, { by: file, late: run.late });
      return;
    }
    const answer = await alone(file, id, load, tests);
    if (caught.has(id)) return;
    if (answer.late || answer.died) isCaught(id, { by: file, late: true });
    else if (answer.index !== undefined) {
      // Green once more with no fault: a test that is red now and then catches nothing.
      const control = await alone(file, undefined, load, tests.filter((t) => t.index === answer.index));
      if (!control.died && !control.late && control.caught === undefined) isCaught(id, { by: `${file}: ${answer.caught}` });
    } else if (answer.caught !== undefined) isCaught(id, { by: `${file}: ${answer.caught}` });
  }));
  console.log(`second pass, a process for each of the others: ${tasks.length} runs of a test file, ${seconds(again)}`);

  const survivors = mine.filter((f) => !caught.has(f.id));
  if (survivors.length > 0) console.log('\nNo test notices:');
  for (const f of survivors) console.log(`${label(f)}${reaching.get(f.id).length === 0 ? '  (no test gets there)' : ''}`);
  // Without this limit such a fault may only make the suite slow, so a person sees which ones it caught.
  const slow = mine.filter((f) => caught.get(f.id)?.late);
  if (slow.length > 0) console.log('\nCaught by the limit of time or memory alone:');
  for (const f of slow) console.log(label(f));
  console.log(`\n${mine.length} faults, ${caught.size} caught${slow.length > 0 ? ` (${slow.length} over the limit of time or memory)` : ''}, ${survivors.length} survived, ${seconds(from)}`);
  return options.strict && survivors.length > 0 ? 1 : 0;
}

let code;
try {
  code = await round();
} catch (err) {
  console.error(`faults: ${err instanceof RoundError ? err.message : err.stack}`);
  code = 2;
} finally {
  clean();
}
process.exit(code);

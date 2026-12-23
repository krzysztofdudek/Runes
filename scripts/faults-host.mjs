// Hosts one test file during a round of planted faults (faults.mjs starts it with faults-hooks.mjs loaded): loads the file once, says of each test it is asked for which places it reaches, then runs the tests it is asked for with one fault switched on after another.
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';

const STAND_IN = new URL('./faults-tests.mjs', import.meta.url).href;
const state = globalThis.__faults;
const { file, log, memory, fresh } = JSON.parse(process.argv[2]);

// A thread of its own, because a fault can hold the main one for ever: it ends the process that takes too much memory or whose round is gone.
new Worker(
  `const parent = process.ppid;
   setInterval(() => { if (process.ppid !== parent || process.memoryUsage.rss() > ${memory}) process.kill(process.pid, 'SIGKILL'); }, 250);`,
  { eval: true, env: {}, execArgv: [] },
).unref();

registerHooks({
  resolve: (specifier, context, next) => (specifier === 'node:test' && context.parentURL !== STAND_IN ? { url: STAND_IN, shortCircuit: true } : next(specifier, context)),
});
// This process counts in memory; the programs its tests start write the places they reach into the log.
state.log = undefined;
process.env.RUNES_FAULTS_LOG = log;

const switchOn = (id) => {
  state.on = id;
  if (id < 0) delete process.env.RUNES_FAULT;
  else process.env.RUNES_FAULT = String(id);
};
const say = (message) => new Promise((resolve) => { process.send(message, resolve); });

/** The places reached since the last call, here and in the programs started meanwhile. */
function places() {
  const found = [];
  state.reached.forEach((yes, n) => { if (yes) found.push(n); });
  state.reached.fill(0);
  if (existsSync(log)) {
    found.push(...readFileSync(log, 'utf8').split('\n').filter(Boolean).map(Number));
    rmSync(log);
  }
  return [...new Set(found)];
}

let stray;
const strayed = (err) => { stray = err ?? new Error('a rejected promise nobody handled'); };
process.on('unhandledRejection', strayed);
process.on('uncaughtException', strayed);

const { tests, runTest, endSuites, testName } = await import(STAND_IN);

/** Why the test is red, or undefined when it is green. */
async function why(t) {
  stray = undefined;
  try {
    await runTest(t);
  } catch (err) {
    return String(err?.message ?? err) || 'red';
  }
  return stray === undefined ? undefined : String(stray?.message ?? stray);
}

/** The first of the tests that is red with the fault on, or undefined. `starting` is told each one before it runs. */
async function firstRed(indexes, starting = () => {}) {
  for (const [at, i] of indexes.entries()) {
    await starting(at);
    if ((await why(tests[i])) !== undefined) return i;
  }
  return undefined;
}

if (fresh !== undefined) {
  // One fault, on from the first line of the first module.
  try {
    await import(pathToFileURL(file).href);
  } catch {
    await say({ caught: 'loading the file' });
    process.exit(0);
  }
  const red = await firstRed(fresh, (running) => say({ running }));
  await say({ caught: red === undefined ? undefined : testName(tests[red]), index: red });
  process.exit(0);
}

try {
  await import(pathToFileURL(file).href);
} catch (err) {
  await say({ unhosted: String(err?.message ?? err) });
  process.exit(0);
}
await say({ loading: places(), count: tests.length });

/** Runs one test with no fault: how long it takes, which places it reaches, and whether it can be asked again in this process. */
async function measure(index) {
  const t = tests[index];
  const from = performance.now();
  const red = await why(t);
  const ms = performance.now() - from;
  const reached = places();
  if (red !== undefined) return { red: `${testName(t)}: ${red}` };
  // A test that is red the second time, with nothing changed, cannot be asked about one fault after another.
  const again = reached.length > 0 && ms < 1000 ? (await why(t)) === undefined : false;
  places();
  return { index, ms, reached, again };
}

process.on('message', async ({ measured, id, tests: indexes }) => {
  if (measured !== undefined) return say(await measure(measured));
  if (id === undefined) {
    await endSuites().catch(() => {});
    process.exit(0);
  }
  switchOn(id);
  const red = await firstRed(indexes);
  switchOn(-1);
  // What a fault leaves behind in the process could make the next one look caught.
  const spoiled = red !== undefined && (await why(tests[red])) !== undefined;
  return say({ id, caught: red === undefined ? undefined : testName(tests[red]), spoiled });
});

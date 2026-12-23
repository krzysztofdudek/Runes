// Stands in for node:test in the process that hosts a test file during a round of planted faults (faults-host.mjs): it keeps the tests a file declares, so one loaded file runs any of them, any number of times.
import { mock as real } from 'node:test';

const suite = (parent, name) => ({ parent, name, before: [], after: [], beforeEach: [], afterEach: [], begun: false });
const whole = suite(undefined, '');
let current = whole;

/** Every test the file declares, in its order. */
export const tests = [];
const suites = [whole];

const parts = (args) => {
  const fn = args.findLast((a) => typeof a === 'function');
  const options = args.find((a) => a !== null && typeof a === 'object') ?? {};
  return { name: typeof args[0] === 'string' ? args[0] : (fn?.name ?? ''), options, fn };
};
const left = (options) => Boolean(options.skip) || Boolean(options.todo);

export function test(...args) {
  const { name, options, fn } = parts(args);
  if (fn !== undefined && !left(options) && !current.left) tests.push({ name, fn, suite: current });
}
export function describe(...args) {
  const { name, options, fn } = parts(args);
  const outer = current;
  current = suite(outer, name);
  current.left = outer.left || left(options);
  suites.push(current);
  try {
    if (fn?.() instanceof Promise) throw new Error(`the suite '${name}' is declared by an async function`);
  } finally {
    current = outer;
  }
}
for (const f of [test, describe]) {
  f.skip = () => {};
  f.todo = () => {};
  f.only = f;
}
test.test = test;
test.describe = describe;
export const it = test;
export { describe as suite };
export default test;
export const mock = real;
const hook = (kind) => (fn) => { current[kind].push(fn); };
export const before = hook('before');
export const after = hook('after');
export const beforeEach = hook('beforeEach');
export const afterEach = hook('afterEach');
Object.assign(test, { it, suite: describe, mock, before, after, beforeEach, afterEach });

const outerFirst = (s) => (s === undefined ? [] : [...outerFirst(s.parent), s]);
const nameOf = (t) => [...outerFirst(t.suite).map((s) => s.name), t.name].filter(Boolean).join(' > ');

function contextOf(name) {
  const ends = [];
  const context = {
    name, fullName: name, signal: new AbortController().signal, mock: new real.constructor(),
    after: (fn) => { ends.push(fn); }, diagnostic() {}, skip() {}, todo() {}, plan() {}, runOnly() {},
    async test(...args) {
      const { name: inner, options, fn } = parts(args);
      if (fn !== undefined && !left(options)) await runBody(`${name} > ${inner}`, fn);
    },
  };
  return { context, end: async () => { context.mock.reset(); for (const fn of ends.reverse()) await fn(context); } };
}

async function runBody(name, fn) {
  const { context, end } = contextOf(name);
  try {
    if (fn.length < 2) await fn(context);
    else await new Promise((resolve, reject) => { fn(context, (err) => (err ? reject(err) : resolve())); });
  } finally {
    await end();
  }
}

/** Runs one test with the hooks around it; throws what the test throws. */
export async function runTest(t) {
  const around = outerFirst(t.suite);
  for (const s of around) {
    if (s.begun) continue;
    s.begun = true;
    for (const fn of s.before) await fn({ name: s.name });
  }
  try {
    for (const s of around) for (const fn of s.beforeEach) await fn({ name: t.name });
    await runBody(t.name, t.fn);
  } finally {
    for (const s of around.toReversed()) for (const fn of s.afterEach) await fn({ name: t.name });
  }
}

export const testName = nameOf;

/** The `after` hooks of the suites that ran, inner ones first. */
export async function endSuites() {
  for (const s of suites.toReversed()) if (s.begun) for (const fn of s.after) await fn({ name: s.name });
}

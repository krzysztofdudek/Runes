// How the tests that guard against work growing faster than its input decide, without a wall clock: they count the steps tree-sitter's accessors take, and where the work is the code's own and cannot be counted without changing it, they compare the processor time of two sizes.
import assert from 'node:assert/strict';

// The full input is eight times the small one: linear work takes about eight times as long, the square sixty-four. The margin on both sides is wide because a loaded machine stretches processor time too.
export const SMALL = 1 / 8;
export const MAX_CPU_RATIO = 24;
// Under this the small run is mostly noise, and Windows counts processor time in steps of 16 ms.
const FLOOR_MS = 20;

/** The result of `fn` and the processor time this process spent in it, in ms. */
export function cpu(fn) {
  const before = process.cpuUsage();
  const value = fn();
  const spent = process.cpuUsage(before);
  return { value, ms: (spent.user + spent.system) / 1000 };
}

/** The cheapest of `reads` runs, since noise only ever adds to one. `run` gives `{ value, ms }`, or a promise of it. */
export async function cheapest(run, reads = 2) {
  let best;
  for (let i = 0; i < reads; i++) {
    const next = await run();
    if (!best || next.ms < best.ms) best = next;
  }
  return best;
}

export function assertCpuRatio(small, full, max = MAX_CPU_RATIO) {
  assert.ok(full.ms < max * Math.max(small.ms, FLOOR_MS), `the small input took ${Math.round(small.ms)} ms of processor time, the full one ${Math.round(full.ms)} ms: over ${max} times`);
}

// Tree-sitter keeps neither a child index nor a parent pointer: `child(i)` steps over the i children before, and `parent` and the siblings search past everything before the node, taken here as its offset in the source.
const BY_INDEX = ['child', 'namedChild'];
const BY_SEARCH = ['parent', 'nextSibling', 'previousSibling', 'nextNamedSibling', 'previousNamedSibling'];
const LISTS = ['children', 'namedChildren'];

/** Runs the synchronous `fn` and counts the steps the accessors of `node`'s class take in it; fails at once past `budget`, so a quadratic read does not run to its end. */
export function withinTreeSteps(node, budget, fn) {
  const proto = Object.getPrototypeOf(node);
  const saved = [];
  const listed = new WeakSet();
  let steps = 0;
  let over = false;
  const add = (n) => {
    steps += n;
    if (steps > budget) {
      over = true;
      throw new Error(`over ${budget} tree steps`);
    }
  };
  const replace = (name, make) => {
    const own = Object.getOwnPropertyDescriptor(proto, name);
    assert.ok(own, `the tree's node has no ${name}`);
    saved.push([name, own]);
    Object.defineProperty(proto, name, make(own));
  };
  for (const name of BY_INDEX) replace(name, (own) => ({ ...own, value(i) { add(i + 1); return own.value.call(this, i); } }));
  for (const name of BY_SEARCH) replace(name, (own) => ({ ...own, get() { add(1 + this.startIndex); return own.get.call(this); } }));
  for (const name of LISTS) replace(name, (own) => ({ ...own, get() { if (!listed.has(this)) { listed.add(this); add(this.childCount); } return own.get.call(this); } }));
  try {
    const value = fn();
    assert.ok(!over, `over ${budget} tree steps`);
    return { value, steps };
  } catch (e) {
    if (over) assert.fail(`more than ${budget} tree steps: the accessors are asked for work that grows faster than the input`);
    throw e;
  } finally {
    for (const [name, own] of saved) Object.defineProperty(proto, name, own);
  }
}

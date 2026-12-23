// How the tests that guard against work growing faster than its input decide, without any clock, so a busy computer cannot turn them red: they count. `withinTreeSteps` and `withinTextSteps` hold one read to a budget, and `assertLinear` compares the counted work of two sizes.
import assert from 'node:assert/strict';
import inspector from 'node:inspector';
import v8 from 'node:v8';
import { Node, Parser } from 'web-tree-sitter';

// The full input is eight times the small one: linear work is about eight times as much, work with a logarithm in it ten or eleven, the square sixty-four.
export const SMALL = 1 / 8;
export const MAX_RATIO = 2 / SMALL;

// V8's own counters say how often every block of the code ran. They count only what is compiled after they are switched on, and a function is compiled at its first call, so this stands at the start of the file and not in `counted`. Under Node's coverage (`npm run coverage`) the counters are Node's: reading them here would empty them, so there nothing is compared, and the run without coverage decides.
const NODE_COUNTS = process.env.NODE_V8_COVERAGE !== undefined && process.env.NODE_V8_COVERAGE !== '';
const session = new inspector.Session();
const ask = (method, params) => {
  let answer;
  session.post(method, params, (error, result) => {
    if (error) throw new Error(`${method}: ${error.message}`);
    answer = result;
  });
  return answer;
};
if (!NODE_COUNTS) {
  // Code that V8 has optimized no longer counts each call of a small function, and when it is optimized depends on the load of the computer: with the optimizer on, one input gave counts twice apart.
  v8.setFlagsFromString('--no-opt');
  v8.setFlagsFromString('--no-maglev');
  session.connect();
  ask('Profiler.enable');
  ask('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
}
const TESTS = new URL('..', import.meta.url).href;

/** How often the blocks of the code under test and of its packages ran since the last call. */
function blocksRun() {
  let runs = 0;
  for (const { url, functions } of ask('Profiler.takePreciseCoverage').result) {
    if (!url.startsWith('file:') || url.startsWith(TESTS)) continue;
    for (const { ranges } of functions) for (const { count } of ranges) runs += count;
  }
  return runs;
}

/** Replaces members of `owner` for the time of a count and gives what puts them back. `make` gets the descriptor that was there. */
function patched(patches) {
  const saved = [];
  for (const [owner, name, make] of patches) {
    const own = Object.getOwnPropertyDescriptor(owner, name);
    assert.ok(own, `there is no ${String(name)} to count`);
    saved.push([owner, name, own]);
    Object.defineProperty(owner, name, { ...own, ...make(own) });
  }
  return () => {
    for (const [owner, name, own] of saved.reverse()) Object.defineProperty(owner, name, own);
  };
}

// Tree-sitter keeps neither a child index nor a parent pointer: `child(i)` steps over the i children before, and `parent` and the siblings search past everything before the node, taken here as its offset in the source.
const BY_INDEX = ['child', 'namedChild'];
const BY_SEARCH = ['parent', 'nextSibling', 'previousSibling', 'nextNamedSibling', 'previousNamedSibling'];
const LISTS = ['children', 'namedChildren'];

const treePatches = (proto, add) => {
  const listed = new WeakSet();
  return [
    ...BY_INDEX.map((name) => [proto, name, (own) => ({ value(i) { add(i + 1); return own.value.call(this, i); } })]),
    ...BY_SEARCH.map((name) => [proto, name, (own) => ({ get() { add(1 + this.startIndex); return own.get.call(this); } })]),
    ...LISTS.map((name) => [proto, name, (own) => ({ get() { if (!listed.has(this)) { listed.add(this); add(this.childCount); } return own.get.call(this); } })]),
  ];
};

/** Runs `fn` under `patches`, which report to `add`, and fails at once past `budget`. */
function within(budget, patches, unit, why, fn) {
  let steps = 0;
  let over = false;
  const restore = patched(patches((n) => {
    steps += n;
    if (steps <= budget) return;
    over = true;
    throw new Error(`over ${budget} ${unit}`);
  }));
  try {
    const value = fn();
    // The code under test may have caught what `add` threw.
    if (!over) return { value, steps };
  } catch (e) {
    if (!over) throw e;
  } finally {
    restore();
  }
  return assert.fail(`more than ${budget} ${unit}: ${why}`);
}

/** Runs the synchronous `fn` and counts the steps the accessors of `node`'s class take in it; fails at once past `budget`, so a quadratic read does not run to its end. */
export const withinTreeSteps = (node, budget, fn) =>
  within(budget, (add) => treePatches(Object.getPrototypeOf(node), add), 'tree steps', 'the accessors are asked for work that grows faster than the input', fn);

const textPatches = (add) => [
  [RegExp.prototype, 'exec', (own) => ({ value(text) {
    const start = this.global || this.sticky ? this.lastIndex : 0;
    const match = own.value.call(this, text);
    add(match !== null ? match.index + match[0].length - start + 1 : this.sticky ? 1 : String(text).length - start + 1);
    return match;
  } })],
  [String.prototype, 'indexOf', (own) => ({ value(text, start = 0) {
    const at = own.value.call(this, text, start);
    add((at === -1 ? this.length : at) - start + 1);
    return at;
  } })],
];

/** Runs the synchronous `fn` and counts the characters its searches read, a regular expression's from where it starts to the end of its match and `indexOf`'s to its find, each to the end of the text when it finds nothing; fails at once past `budget`. A sticky expression that does not match counts one. */
export const withinTextSteps = (budget, fn) => within(budget, textPatches, 'characters read', 'the searches do work that grows faster than the text', fn);

// What a built-in of the language reads or copies beside the blocks of the code: one call of `slice` in a loop is one block and may be the whole list again.
const sizeOf = (v) => (typeof v === 'string' || Array.isArray(v) ? v.length : 1);
const iterator = (of) => Object.getPrototypeOf(of[Symbol.iterator]());
const found = (at, length) => (at === -1 ? length : at + 1);
const builtInPatches = (add) => {
  const after = (owner, names, cost) => names.map((name) => [owner, name, (own) => ({ value(...args) { const out = Reflect.apply(own.value, this, args); add(1 + cost(this, out, args)); return out; } })]);
  return [
    ...after(Array.prototype, ['indexOf'], (list, at) => found(at, list.length)),
    ...after(Array.prototype, ['includes', 'lastIndexOf', 'reverse', 'sort', 'join', 'fill', 'copyWithin', 'unshift'], (list) => list.length),
    ...after(Array.prototype, ['slice', 'concat', 'flat', 'toSorted', 'toReversed'], (_, out) => out.length),
    // What is behind the place moves.
    ...after(Array.prototype, ['splice'], (list, out, [start]) => out.length + (start < 0 ? -start : Math.max(0, list.length - start))),
    ...after(Array, ['from'], (_, out) => out.length),
    ...after(Object, ['keys', 'values', 'entries', 'getOwnPropertyNames'], (_, out) => out.length),
    ...after(Object, ['assign', 'fromEntries'], (_, out) => Object.keys(out).length),
    ...after(String.prototype, ['includes', 'lastIndexOf', 'toLowerCase', 'toUpperCase', 'normalize', 'replaceAll', 'split'], (text) => text.length),
    ...after(String.prototype, ['repeat', 'padStart', 'padEnd'], (_, out) => out.length),
    ...after(JSON, ['parse'], (_, __, [text]) => sizeOf(text)),
    ...after(JSON, ['stringify'], (_, out) => sizeOf(out)),
    // A spread and a `for … of`, by what they take and not by what is there.
    ...[iterator([]), iterator(new Set()), iterator(new Map()), iterator('')].flatMap((proto) => after(proto, ['next'], () => 0)),
  ];
};

// The parser asks for its text piece by piece, so what is read again is asked for again.
const PIECE = 5120;
const parsePatches = (add) => [
  [Parser.prototype, 'parse', (own) => ({ value(text, ...rest) {
    const read = typeof text === 'string' ? (index) => text.slice(index, index + PIECE) : text;
    return own.value.call(this, (index, at) => { const piece = read(index, at); add(Math.min(piece?.length ?? 0, PIECE)); return piece; }, ...rest);
  } })],
  ...['text'].map((name) => [Node.prototype, name, (own) => ({ get() { const out = own.get.call(this); add(1 + out.length); return out; } })]),
  ...['descendantsOfType'].map((name) => [Node.prototype, name, (own) => ({ value(...args) { add(this.descendantCount); return own.value.apply(this, args); } })]),
];

// The most a count may reach while `assertLinear` reads its full input.
const full = { limit: Infinity, why: '' };

/** The result of the synchronous `fn` and the work it was: how often each block of the code ran, and what the accessors of the tree, the parser, the searches of a text and the built-ins that read or copy a list or a text went through. The same input gives the same count, whatever else the computer does. What no count sees is a copy by `{ ...object }`, which nothing under test does to an object that grows, and the parser's work beyond the text it reads. */
export function counted(fn) {
  if (NODE_COUNTS) return { value: fn(), steps: undefined };
  let steps = 0;
  const { limit } = full;
  let over = false;
  const add = (n) => {
    steps += n;
    if (steps <= limit || over) return;
    // Once, since making the error counts too. A square does not run to its end; where the code under test catches the error, `assertRatio` still sees the count.
    over = true;
    throw new Error(`over ${limit} steps: ${full.why}`);
  };
  blocksRun();
  const restore = patched([...treePatches(Node.prototype, add), ...textPatches(add), ...builtInPatches(add), ...parsePatches(add)]);
  let value;
  try {
    value = fn();
  } finally {
    restore();
  }
  return { value, steps: steps + blocksRun() };
}

const why = (small, max) => `the small input took ${small.steps} steps, and ${max} times that is the limit`;

/** Holds the counted work of a full input to `max` times that of the small one. */
export function assertRatio(small, large, max = MAX_RATIO) {
  if (NODE_COUNTS) return;
  assert.ok(small.steps > 0 && large.steps < max * small.steps, `${large.steps} steps: ${why(small, max)}`);
}

/** `assertRatio` over a read of an input and of one eight times its size, each read once; gives the full read. */
export async function assertLinear(runSmall, runFull, max = MAX_RATIO) {
  const small = await runSmall();
  if (!NODE_COUNTS) Object.assign(full, { limit: max * small.steps, why: why(small, max) });
  try {
    const large = await runFull();
    assertRatio(small, large, max);
    return large;
  } finally {
    full.limit = Infinity;
  }
}

// The counts the tests of linear work decide by (test/helpers/work.mjs): each kind of work that grows with the square of its input is seen, the linear work beside it passes, and one input gives one count.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertLinear, counted, SMALL } from './helpers/work.mjs';
import { host } from './helpers/tree-sitter.mjs';

const COUNTS = !process.env.NODE_V8_COVERAGE;
const dir = mkdtempSync(join(tmpdir(), 'runes-work-'));
after(() => rmSync(dir, { recursive: true, force: true }));

// The code that is counted stands outside test/, as the code of Runes does: what runs in a test itself is not counted.
writeFileSync(join(dir, 'planted.mjs'), `
const list = (n) => Array.from({ length: n }, (_, i) => i);
const each = (n, once) => { let seen = 0; for (let i = 0; i < n; i++) seen += once(i); return seen; };
export const linear = {
  'a loop': (n) => each(n, () => 1),
  'a callback for each entry': (n) => list(n).map((x) => x + 1).filter((x) => x % 2).length,
  'a set asked for each entry': (n) => { const all = new Set(list(n)); return each(n, (i) => (all.has(i) ? 1 : 0)); },
  'one sort, one copy and one spread': (n) => [...list(n).slice().sort((a, b) => a - b)].length,
  'a loop left at once over a long list': (n) => { const all = list(n); return each(n, () => { for (const x of all) return x; return 0; }); },
  'a sticky expression at each place': (n) => { const text = 'ab '.repeat(n); const word = /[a-z]+|\\s/y; let c = 0; while (word.test(text)) c++; return c; },
};
export const square = {
  'a loop in a loop': (n) => each(n, (i) => each(i, () => 1)),
  'a callback over the list for each entry': (n) => { const all = list(n); return each(n, () => all.filter((x) => x < 0).length); },
  'a list copied by a spread for each entry': (n) => { let all = []; for (let i = 0; i < n; i++) all = [...all, i]; return all.length; },
  'a list copied by slice for each entry': (n) => { const all = list(n); return each(n, () => all.slice().length); },
  'a list joined again for each entry': (n) => { let all = []; for (let i = 0; i < n; i++) all = all.concat(i); return all.length; },
  'includes for each entry': (n) => { const all = list(n); return each(n, () => (all.includes(-1) ? 1 : 0)); },
  'indexOf for each entry': (n) => { const all = list(n); return each(n, () => all.indexOf(-1)); },
  'the first entry taken out again and again by splice': (n) => { const all = list(n); while (all.length > 1) all.splice(0, 1); return all.length; },
  'the keys of an object for each entry': (n) => { const all = Object.fromEntries(list(n).map((i) => ['k' + i, i])); return each(n, () => Object.keys(all).length); },
  'a text split for each line': (n) => { const text = 'a\\n'.repeat(n); return each(n, () => text.split('\\n').length); },
  'an expression from the start of the text for each line': (n) => { const text = 'a\\n'.repeat(n); return each(n, () => (/b/.test(text) ? 1 : 0)); },
  'a text searched to its end for each line': (n) => { const text = 'a\\n'.repeat(n); return each(n, () => (text.includes('b') ? 1 : 0)); },
};
export const onTree = {
  'child by its index for each child': (root) => { let seen = 0; for (let i = 0; i < root.childCount; i++) seen += root.child(i).childCount; return seen; },
  'the parent of each child': (root) => root.children.filter((child) => child.parent !== null).length,
  'the text of the file for each child': (root) => root.children.filter(() => root.text === '').length,
  'a search of the tree for each child': (root) => root.children.filter(() => root.descendantsOfType('nothing').length > 0).length,
};
export const inTree = { 'the children, each with its text': (root) => root.children.filter((child) => child.text !== '').length };
export const parsedAgain = (parser, text, n) => { for (let i = 0; i < n; i++) parser.parse(text).delete(); };
`);
const planted = await import(pathToFileURL(join(dir, 'planted.mjs')).href);
const N = 800;
const red = (run) => (COUNTS ? assert.rejects(run, /16 times that is the limit/) : run());

describe('the count of work', () => {
  for (const [name, run] of Object.entries(planted.linear)) test(`linear work passes: ${name}`, () => assertLinear(() => counted(() => run(N * SMALL)), () => counted(() => run(N))));
  for (const [name, run] of Object.entries(planted.square)) test(`a square is seen: ${name}`, () => red(() => assertLinear(() => counted(() => run(N * SMALL)), () => counted(() => run(N)))));

  const overTree = (run) => {
    const read = (lines) => host.withParsedFile('wide.js', '"a(\n'.repeat(lines), (tree) => counted(() => run(tree.rootNode)));
    return () => assertLinear(() => read(N * SMALL), () => read(N));
  };
  for (const [name, run] of Object.entries(planted.inTree)) test(`linear work passes: ${name}`, overTree(run));
  for (const [name, run] of Object.entries(planted.onTree)) test(`a square is seen: ${name}`, () => red(overTree(run)));

  test('a square is seen: the text of a file parsed again for each of its lines', async () => {
    const parser = await host.getParser('.js');
    const read = (lines) => counted(() => planted.parsedAgain(parser, 'a;\n'.repeat(lines), lines));
    await red(() => assertLinear(() => read(400 * SMALL), () => read(400)));
  });

  test('one input gives one count, also when the code has run often', { skip: !COUNTS }, () => {
    const count = () => counted(() => planted.square['a callback over the list for each entry'](300)).steps;
    const first = count();
    for (let i = 0; i < 20; i++) assert.equal(count(), first);
  });
});

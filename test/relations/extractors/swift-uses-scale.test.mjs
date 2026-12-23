// Large Swift files are read in proportion to their size. These tests stand apart from swift-uses.test.mjs because the test runner runs files side by side and the tests of one file one after another.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withParsedFile } from '../../helpers/tree-sitter.mjs';
import { swiftUses } from '../../../dist/relations/extractors/swift-uses.mjs';
import { lineReader } from '../../../dist/relations/extractors/lines.mjs';

/** The uses of `code`, and the steps taken for them. */
const counted = (code) => withParsedFile('A.swift', code, (tree) => {
  let steps = 0;
  const found = swiftUses(tree.rootNode, lineReader(code), () => (steps += 1));
  return { found, steps };
});

test('a file of 1 MB is read in proportion to its size', async () => {
  const unit = 'struct S { let a: A; func f(x: B) -> C { let Y = D(x); return E.f(Y) } }\n';
  const times = Math.ceil((1 << 20) / unit.length);
  const half = await counted(unit.repeat(times >> 1));
  const whole = await counted(unit.repeat(times));
  assert.ok(whole.steps < 2.2 * half.steps, `${half.steps} then ${whole.steps}`);
  assert.ok(whole.found.length >= 5 * times);
});

test('5000 closures one inside another are read without recursion, in proportion to their number', async () => {
  const nest = (n) => `let a = ${'{ (x: A) in B.c(x)\n'.repeat(n)}${'}'.repeat(n)}\n`;
  const half = await counted(nest(2500));
  const whole = await counted(nest(5000));
  assert.ok(whole.steps < 2.2 * half.steps, `${half.steps} then ${whole.steps}`);
});

test('a chain of 10000 calls and one of 10000 members give a bounded number of uses', async () => {
  const calls = (n) => `let a = Order${'.a()'.repeat(n)}\n`;
  const half = await counted(calls(5000));
  const whole = await counted(calls(10000));
  assert.ok(whole.steps < 2.2 * half.steps, `${half.steps} then ${whole.steps}`);
  assert.equal(whole.found.length, 2);
  const members = await counted(`let a = A${'.B'.repeat(10000)}\nlet b: C${'.D'.repeat(10000)}\n`);
  assert.equal(members.found.length, 64);
});

test('2000 cases in one #if are read in proportion to their number', async () => {
  const code = (n) => `func f() { switch x {\n#if DEBUG\n${'case A.b: C.d\n'.repeat(n)}#endif\n} }\n`;
  const half = await counted(code(1000));
  const whole = await counted(code(2000));
  assert.ok(whole.steps < 2.2 * half.steps, `${half.steps} then ${whole.steps}`);
});

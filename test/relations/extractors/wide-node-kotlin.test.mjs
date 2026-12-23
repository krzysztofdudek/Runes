// Wide nodes in Kotlin (test/helpers/wide-node.mjs says how a read is decided to be linear). They stand in several files because the test runner runs files side by side and the tests of one file one after another.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readsLinearly } from '../../helpers/wide-node.mjs';
import * as relations from '../../helpers/internal/relations.mjs';

describe('a node with very many children is read in time linear in their number', () => {
  // Kotlin recovery reads a damaged file one top-level declaration at a time. A file of many damaged declarations re-reads each of them; a file whose first declaration never closes its bracket is one declaration as long as the file, on which the grammar's own error recovery re-reads its input a number of times that grows with the square of its length, until the reader's own bound on reads stops it. The small input is large enough for the bound to hold in it: 2 000 characters of the property, 10 000 of the function.
  describe('malformed Kotlin, each line damaged', () => {
    const kotlinLines = (line, size) => (scale) => {
      let code = '';
      for (let i = 0; code.length < size * scale; i++) code += line(i);
      return code;
    };
    const marked = (key) => [{ symbolKey: key, line: 1 }, { symbolKey: '*', line: 1 }, { symbolKey: 'AKt', line: 1 }];

    it('a function whose body is a stray parenthesis on every line declares each function', async () => {
      const make = kotlinLines((i) => `fun f${i}() = )\n`, 10_000);
      const { uses, declarations } = await readsLinearly(relations.kotlinExtractor, 'A.kt', 'kotlin', make);
      const lines = make(1).split('\n').length - 1;
      assert.deepEqual(uses, []);
      assert.deepEqual(declarations, [...Array.from({ length: lines }, (_, i) => ({ symbolKey: `f${i}`, line: i + 1 })), { symbolKey: 'AKt', line: 1 }]);
    });

    it('an annotated function whose parameter list never closes', async () => {
      const { uses, declarations } = await readsLinearly(relations.kotlinExtractor, 'A.kt', 'kotlin', kotlinLines(() => '@A.B fun f(\n', 40_000), 1 / 4);
      assert.deepEqual(uses, []);
      assert.deepEqual(declarations, marked('f'));
    });

    it('a property of a generic type whose initializer never closes', async () => {
      const { uses, declarations } = await readsLinearly(relations.kotlinExtractor, 'A.kt', 'kotlin', kotlinLines(() => 'val x: A.B<C> = (\n', 16_000));
      assert.deepEqual(uses, []);
      assert.deepEqual(declarations, marked('x'));
    });
  });
});

// Wide nodes in every language but Kotlin, C# having its longer inputs in wide-node-csharp.test.mjs (test/helpers/wide-node.mjs says how a read is decided to be linear). They stand in several files because the test runner runs files side by side and the tests of one file one after another.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { malformed, readsLinearly, repeatTo, SIZE } from '../../helpers/wide-node.mjs';
import * as relations from '../../helpers/internal/relations.mjs';

describe('a node with very many children is read in time linear in their number', () => {
  it('malformed JavaScript of 388 000 characters', async () => {
    const { uses, declarations } = await readsLinearly(relations.typescriptExtractor, 'm.js', 'javascript', malformed);
    assert.deepEqual([uses.length, declarations.length], [0, 0]);
  });

  // Each line is a comparison with an import() chain on its right: whether the chain is a type argument is read from what follows the comparison, which the walk hands over without asking the comparison for its sibling.
  for (const [name, filePath, language] of [
    ['TypeScript', 'm.ts', 'typescript'],
    ['TSX', 'm.tsx', 'tsx'],
  ]) {
    it(`malformed ${name} of 388 000 characters whose lines compare with an import type`, async () => {
      const line = "g<import('x').T>(\n";
      const { uses, declarations } = await readsLinearly(relations.typescriptExtractor, filePath, language, (scale) => repeatTo(line, SIZE * scale));
      assert.equal(uses.length, Math.floor(SIZE / line.length));
      assert.deepEqual(uses[0], { candidates: [{ kind: 'path', specifier: 'x', callForm: 'import' }], kind: 'import', line: 1 });
      assert.equal(declarations.length, 0);
    });
  }

  it('a Go file whose one string literal holds 6 million characters of escapes', async () => {
    const make = (scale) => `package a\n\nimport "fmt"\n\nvar _x = "${repeatTo('\\x1f', 6_000_000 * scale)}"\n\nfunc main() { fmt.Println(_x) }\n`;
    const { uses, declarations } = await readsLinearly(relations.goExtractor, 'b.go', 'go', make);
    assert.deepEqual(uses.map((u) => u.candidates[0].specifier), ['fmt']);
    assert.deepEqual(declarations, [{ symbolKey: 'main', line: 7 }]);
  });

  // Kotlin's one declaration is its mark for a file whose declarations cannot all be read.
  for (const [name, extractor, filePath, language, make, declared = []] of [
    ['Java', relations.javaExtractor, 'A.java', 'java', malformed],
    ['Kotlin', relations.kotlinExtractor, 'A.kt', 'kotlin', malformed, [{ symbolKey: '*', line: 1 }]],
    ['PHP', relations.phpExtractor, 'a.php', 'php', (scale) => `<?php\n${malformed(scale)}`],
    ['Rust', relations.rustExtractor, 'a.rs', 'rust', malformed],
    ['Ruby', relations.rubyExtractor, 'a.rb', 'ruby', malformed],
    ['Python', relations.pythonExtractor, 'a.py', 'python', malformed],
    ['C', relations.cExtractor, 'a.c', 'c', malformed],
    ['C++', relations.cppExtractor, 'a.cpp', 'cpp', malformed],
    ['C#', relations.csharpExtractor, 'A.cs', 'csharp', malformed],
  ]) {
    it(`malformed ${name} of 388 000 characters`, async () => {
      const { uses, declarations } = await readsLinearly(extractor, filePath, language, make);
      assert.deepEqual(uses, []);
      assert.deepEqual(declarations, declared);
    });
  }

  it('a Python file of 20 000 decorated top-level functions declares each of them', async () => {
    const count = 20_000;
    const make = (scale) => {
      let code = '';
      for (let i = 0; i < count * scale; i++) code += `@traced\ndef handler_${i}():\n    pass\n`;
      return code;
    };
    const { uses, declarations } = await readsLinearly(relations.pythonExtractor, 'a.py', 'python', make);
    assert.equal(uses.length, 0);
    assert.equal(declarations.length, count);
    assert.deepEqual(declarations[count - 1], { symbolKey: `handler_${count - 1}`, line: 3 * count - 1 });
  });

  // The count is what makes a comparison of every reference with every other one show: at 40 000 it stayed under the limit beside the linear work.
  it('a Ruby file of 160 000 top-level constant references gives each its edge', async () => {
    const count = 160_000;
    const make = (scale) => {
      let code = '';
      for (let i = 0; i < count * scale; i++) code += `Billing::Invoice${i}.post\n`;
      return code;
    };
    const { uses } = await readsLinearly(relations.rubyExtractor, 'a.rb', 'ruby', make);
    assert.equal(uses.length, count);
  });
});

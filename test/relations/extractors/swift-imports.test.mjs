// The uses an `import` of Swift gives: the module, or the one declaration it names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { swiftExtractor } from '../../../dist/relations/extractors/swift.mjs';

const uses = (code) => withParsedFile('A.swift', code, (tree) => swiftExtractor.uses(parsedFile('A.swift', code, tree, 'swift'))
  .map(({ candidates: [{ specifier, callForm, within }], line, kind }) => {
    assert.equal(kind, 'import');
    assert.equal(within, '');
    return `${line} ${callForm.slice(6)} ${specifier}`;
  }));

test('a module, with every attribute and access', async () => {
  const forms = ['', '@testable ', '@_exported ', '@preconcurrency ', '@_implementationOnly ', '@_spi(Testing) ', '@retroactive ', 'public ', 'package ', 'internal ', 'fileprivate ', 'private ', '@testable @_exported public '];
  for (const form of forms) assert.deepEqual(await uses(`${form}import Core\n`), ['1 module Core'], form);
});

test('a module by a longer path is the module', async () => {
  assert.deepEqual(await uses('import os.log\n'), ['1 module os']);
});

test('one declaration of every kind, by a dot and by a module selector', async () => {
  for (const kind of ['struct', 'class', 'enum', 'protocol', 'typealias', 'func', 'let', 'var']) {
    assert.deepEqual(await uses(`import ${kind} Core.Order\n`), ['1 declaration Core.Order'], kind);
    assert.deepEqual(await uses(`@testable import ${kind} Core::Order\n`), ['1 declaration Core::Order'], kind);
  }
  assert.deepEqual(await uses('public import struct Core.Outer.Inner\n'), ['1 declaration Core.Outer.Inner']);
});

test('two imports in one line, backticks, a dead branch', async () => {
  assert.deepEqual(await uses('import A; import struct B.C\n'), ['1 module A', '1 declaration B.C']);
  assert.deepEqual(await uses('import `Type`\n#if false\nimport Dead\n#else\nimport Live\n#endif\n'), ['1 module Type', '5 module Live']);
});

test('the line is that of the name', async () => {
  assert.deepEqual(await uses('@testable\nimport\n  Core\n'), ['3 module Core']);
});

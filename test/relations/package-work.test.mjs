// How much reading a file's package costs: one walk of the tree is the extractor's own, and finding the `package` line must not be a second one.
import assert from 'node:assert/strict';
import { describe, it, expect } from '../helpers/expect.mjs';
import { withParsedFile, parsedFile } from '../helpers/tree-sitter.mjs';
import { extractorForLanguage } from '@chrisdudek/runes/relations';
import { walk } from '@chrisdudek/runes/ast';

/** The steps the tree cursors of `fn` take. */
function cursorSteps(root, fn) {
  const cursor = root.walk();
  const proto = Object.getPrototypeOf(cursor);
  cursor.delete();
  const saved = ['gotoFirstChild', 'gotoNextSibling'].map((name) => [name, proto[name]]);
  let steps = 0;
  for (const [name, own] of saved) proto[name] = function () { steps++; return own.call(this); };
  try {
    fn();
    return steps;
  } finally {
    for (const [name, own] of saved) proto[name] = own;
  }
}

/** The steps `declarations` takes over `code`, less the steps of `walks` walks of its tree. */
async function beyondWalks(language, ext, code, walks) {
  return withParsedFile(`x${ext}`, code, (tree) => {
    const file = parsedFile(`x${ext}`, code, tree, language);
    const one = cursorSteps(tree.rootNode, () => walk(tree.rootNode, () => {}));
    return cursorSteps(tree.rootNode, () => extractorForLanguage(language).declarations(file)) - walks * one;
  });
}

const javaClass = (n) => `package com.app;\nclass A {\n${Array.from({ length: n }, (_, i) => `  int f${i} = ${i};`).join('\n')}\n}\n`;
const kotlinClass = (n) => `package com.app\nclass A {\n${Array.from({ length: n }, (_, i) => `  val f${i} = ${i}`).join('\n')}\n}\n`;

describe('the walk to the package does not grow with the file', () => {
  it('Java: the declarations of a file are read in one walk of it', async () => {
    for (const n of [250, 2000]) {
      const beyond = await beyondWalks('java', '.java', javaClass(n), 1);
      assert.ok(beyond <= 16, `${beyond} steps beyond one walk at ${n} members`);
    }
  });
  it('Kotlin: the declarations of a file are read in one walk of it', async () => {
    for (const n of [250, 2000]) {
      const beyond = await beyondWalks('kotlin', '.kt', kotlinClass(n), 1);
      assert.ok(beyond <= 16, `${beyond} steps beyond one walk at ${n} members`);
    }
  });
});

// A damaged file can hold its `package` line anywhere, and more than one: the last one that is not inside another is the file's.
describe('the package of a damaged file', () => {
  const keys = (language, ext, code) => withParsedFile(`x${ext}`, code, (tree) => extractorForLanguage(language).declarations(parsedFile(`x${ext}`, code, tree, language)).map((d) => d.symbolKey));
  it('Java: inside a block, after another, or behind a stray bracket', async () => {
    expect(await keys('java', '.java', 'class A { void f() { package in.body; } }\n')).toEqual(['in.body.A']);
    expect(await keys('java', '.java', 'package a.b;\nclass A {}\npackage c.d;\n')).toEqual(['c.d.A']);
    expect(await keys('java', '.java', '}\npackage a.b;\nclass A {}\n')).toEqual(['a.b.A']);
  });
  it('Kotlin: after another, and not out of a part the parser could not read', async () => {
    expect(await keys('kotlin', '.kt', 'package a.b\nclass A\npackage c.d\n')).toEqual(['c.d.A']);
    expect(await keys('kotlin', '.kt', '}\npackage a.b\nclass A\n')).toEqual(['a.b.A', 'a.b.*']);
  });
});

// What the reader of Less gives for an `@import`: its form and the line of its address.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { runExtractor } from '../../helpers/tree-sitter.mjs';
import { lessExtractor } from '../../../dist/relations/extractors/less.mjs';

const uses = async (code) => (await runExtractor(lessExtractor, 'less', '.less', code)).uses.map((use) => `${use.line}:${use.candidates[0].callForm}:${use.candidates[0].specifier}`);
const forms = async (code) => (await uses(code)).map((use) => use.split(':')[1]);

describe('the form of an @import', () => {
  const rows = [
    ['"a"', 'less-import'],
    ['(reference) "a"', 'less-import'],
    ['(inline) "a"', 'less-inline'],
    ['(css, inline) "a.css"', 'less-inline'],
    ['(css) "a"', 'style-import'],
    ['(once) "a.css"', 'style-import'],
    ['(optional, multiple) "a.css"', 'style-import'],
    ['(less, css) "a"', 'style-import'],
    ['(css, less) "a.css"', 'less-import'],
    ['(less) "a.css"', 'less-import'],
    ['"a.css"', 'style-import'],
    ['"a.css?v=1"', 'style-import'],
    ['"x?css"', 'style-import'],
    ['"a.CSS"', 'less-import'],
    ['"a.css#x"', 'less-import'],
    ['"a" layer(q)', 'style-import'],
    ['"a" /* c */ layer (q)', 'style-import'],
    ['"a" layer', 'less-import'],
    ['"a" LAYER(q)', 'less-import'],
    ['"a" //c\n layer(q)', 'style-import'],
    ['"a" /* layer(q) */ screen', 'less-import'],
    ['"a" layer(q), screen', 'less-import'],
    ['"a" layer(q) /* , */ supports(font: "a", b)', 'style-import'],
    ['"a" screen, layer(q)', 'less-import'],
    ['url("a") layer(q)', 'style-import'],
    ['url(a.css) layer(q)', 'style-import'],
    ['(css) url(a) layer(q)', 'style-import'],
    ['url(~"a.css")', 'style-import'],
    ['url("a.css" )', 'style-import'],
    ['(less) url("a.css")', 'less-import'],
    ["(less)'a.css'", 'less-import'],
    ['(less)/* c */url(a.css)', 'less-import'],
    ['/* c */ (less) "a.css"', 'less-import'],
    ['( /* css */ less // css\n ) "a.css"', 'less-import'],
    ['(css) "a"', 'style-import'],
    ['(less,) "a"', 'less-import'],
    ['(inline) "a" layer(q)', 'less-inline'],
    ['url(a.css)', 'style-import'],
  ];
  for (const [written, form] of rows) it(written, async () => expect(await forms(`@import ${written};`)).toEqual([form]));
  it('is plain CSS without white space behind the word', async () => {
    for (const code of ['@import"a";', "@import'a';", '@import/* c */"a";', '@import/* c */ "a";', '@import/* c */url(a.css);', '@import//c\n"a.less";']) expect(await forms(code)).toEqual(['style-import']);
  });
  it('is none where a name of `@value` stands in an address Less leaves in its output', async () => {
    for (const address of ['"./a.css"', '(css) "./a"', 'url(a.css)', '"a.less" layer(q)']) {
      expect(await uses(`@value a: q;\n@import ${address};`)).toEqual([]);
      expect(await uses(`@import ${address};\n@value a, b from "q.css";`)).toEqual(['2:style-from:q.css']);
      expect(await forms(`@value ab: q;\n@import ${address};`)).toEqual(['style-import']);
    }
    expect(await uses('@value a: q;\n@import "./a";')).toEqual(['2:less-import:./a']);
  });
  it('is none without an address', async () => {
    for (const code of ['@import foo("a");', '@import url(var(--x));', '@import;']) expect(await uses(code)).toEqual([]);
  });
  it('is none with options and no white space behind the word, because no tool takes the file', async () => {
    for (const options of ['(less)', '(css)', '(inline)', '(optional)', '(css, less)', '/* c */(less)', '//c\n(less) ', '(less) ', '(less)/* c */']) {
      for (const address of ['"a.css"', "'a.css'", 'url(a.css)', 'url("a.css")']) expect(await uses(`@import${options}${address};`)).toEqual([]);
    }
  });
  it('is none where Less writes the address out without its quotes', async () => {
    for (const address of ['~"a.css"', '~"a" layer(q)', 'url(a) layer(q)', 'url(~"a") layer(q)', '(css) ~"a"', '(less) url(a.css) layer(q)']) expect(await uses(`@import ${address};`)).toEqual([]);
  });
  it('keeps the white space behind an address without quotes, which Less looks for too', async () => {
    expect(await uses('@import url( a );')).toEqual(['1:less-import:a ']);
    expect(await uses('@import (css) url( a.css );')).toEqual(['1:style-import:a.css']);
  });
  it('counts in the output only at the top level, without `reference` and `~`', async () => {
    for (const code of ['.a { @import "a.css"; }', '@media print { @import "a.css"; }', '.m() { @import "a.css"; }', '@import (reference) "a.css";', '@import (reference, css) "a";', '@import(reference)"a";', '@import ~"a.css";']) expect(await uses(code)).toEqual([]);
  });
  it('is none for an empty address, a query alone, `data:`, another case of the word, and a variable named so', async () => {
    for (const code of ['@import "";', '@import "?x=1";', '@import "data:text/css,a{}";', '@Import "a";', '@import: "a";']) expect(await uses(code)).toEqual([]);
  });
  it('is computed with a variable in the address', async () => {
    expect(await forms('@import "@{t}/a"; @import url(@a); @import "@{t}.css";')).toEqual(['computed', 'computed', 'computed']);
  });
  it('stands on the line of its address, also with lone CR line ends and under a broken place', async () => {
    expect(await uses('@import\n  "a";')).toEqual(['2:less-import:a']);
    expect(await uses('.a { top: 0 }\r@import "a";\r')).toEqual(['2:less-import:a']);
    expect(await uses('.a {\n  b: c;\n\n@import "a";')).toEqual(['4:less-import:a']);
    expect(await uses('@import "a\\\r\nb";')).toEqual(['1:less-import:a\\\nb']);
  });
});

describe('an @import in a place the grammar cannot read', () => {
  it('counts, where Less reads the file', async () => {
    // Each of these compiles with Less 4.9.1 and has an error in its tree.
    expect(await uses('.a:not ([tabindex]) { b: c }\n@import "z";')).toEqual(['2:less-import:z']);
    expect(await uses('.a { b: "x\ny"; }\n@import "z";')).toEqual(['3:less-import:z']);
    expect(await uses('.a { b: red !ie; }\n.m() { @import "z"; }')).toEqual(['2:less-import:z']);
  });
});

describe('a large Less file', () => {
  it('is read once: a value of 1 MB', async () => {
    const started = performance.now();
    expect(await uses(`.a { b: ${'x '.repeat(500_000)}; }\n@import "z";`)).toEqual(['2:less-import:z']);
    expect(performance.now() - started < 10_000).toBe(true);
  });
  it('is read once: many imports in many blocks', async () => {
    const started = performance.now();
    expect((await uses('.a { @import "b"; }\n'.repeat(20_000))).length).toBe(20_000);
    expect(performance.now() - started < 20_000).toBe(true);
  });
});

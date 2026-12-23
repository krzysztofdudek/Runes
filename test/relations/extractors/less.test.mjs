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
    ['(inline) "a" layer(q)', 'less-inline'],
    ['url(a.css)', 'style-import'],
  ];
  for (const [written, form] of rows) it(written, async () => expect(await forms(`@import ${written};`)).toEqual([form]));
  it('is plain CSS without white space behind the word', async () => {
    for (const code of ['@import"a";', '@import(less)"a";', '@import/* c */"a";']) expect(await forms(code)).toEqual(['style-import']);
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

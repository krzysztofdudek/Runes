import { describe, it, expect } from '../../helpers/expect.mjs';
import { withParsedFile } from '../../helpers/tree-sitter.mjs';
import { lessAddress, lessUse } from '../../../dist/relations/extractors/less-text.mjs';

/** Every address the strings and `url()` of `code` hold, in the order they stand in; a string inside a `url()` belongs to it. */
const addresses = (code) =>
  withParsedFile('a.less', code, (tree) => {
    const out = [];
    let walked = 0;
    for (const node of tree.rootNode.descendantsOfType(['string_value', 'call_expression'])) {
      if (node.startIndex < walked) continue;
      const address = lessAddress(node);
      if (node.type === 'call_expression' && node.text.startsWith('url(')) walked = node.endIndex;
      if (address !== undefined) out.push(address);
    }
    return out;
  });
const read = async (code) => (await addresses(code)).map(({ written, specifier, computed, escaped }) => [written, specifier, computed, escaped]);
const value = (text) => read(`a{b: ${text}}`);
const plain = (text) => [[text, text, false, false]];

describe('the address of a string in Less', () => {
  it('is what stands between the quotes', async () => {
    expect(await read('@import "a/b.less";')).toEqual(plain('a/b.less'));
    expect(await read("@import 'a b';")).toEqual(plain('a b'));
  });
  it('is kept as written, and read with its escapes beside that', async () => {
    expect(await read('@import "\\61 %20";')).toEqual([['\\61 %20', 'a%20', false, false]]);
  });
  it('keeps the line break of a string continued with `\\`, as LF, which Less reads for every line end', async () => {
    for (const end of ['\n', '\r\n', '\r']) expect(await read(`@import "a\\${end}b";`)).toEqual([['a\\\nb', 'ab', false, false]]);
  });
  it('may stand behind `~`', async () => {
    expect(await read('@import ~"a.css";')).toEqual([['a.css', 'a.css', false, true]]);
    expect(await read('@import ~ "a";')).toEqual([['a', 'a', false, true]]);
  });
  it('is computed with `@{…}` or `${…}` in it, and not with an `@` or `$` alone', async () => {
    for (const address of ['@{a}/b', '${a}/b', '@{m[k]}', '@{m[@k][j]}/b']) expect(await read(`@import "${address}";`)).toEqual([[address, address, true, false]]);
    for (const address of ['@2x.png', 'a$b', '@{ a }', '@{}']) expect(await read(`@import "${address}";`)).toEqual(plain(address));
  });
});

describe('the address of a url() in Less', () => {
  it('is read with and without quotes, over several lines too', async () => {
    for (const code of ['url(a.png)', 'url( a.png)', 'url("a.png")', 'url(\n  a.png)', 'url("a.png" /* c */)']) expect(await value(code)).toEqual(plain('a.png'));
    expect(await value('url(//cdn/a.png)')).toEqual(plain('//cdn/a.png'));
    expect(await value('url(~"a.png")')).toEqual([['a.png', 'a.png', false, true]]);
    expect(await value('url(~/a.png)')).toEqual(plain('~/a.png'));
  });
  it('is kept as written without quotes too', async () => {
    expect(await value('url(a\\ b.png)')).toEqual([['a\\ b.png', 'a b.png', false, false]]);
    expect(await value('url(a\\ )')).toEqual([['a\\ ', 'a ', false, false]]);
  });
  it('is written with the white space behind it, as Less opens it', async () => {
    expect(await value('url( a.png )')).toEqual([['a.png ', 'a.png', false, false]]);
    expect(await value('url(a.png\r\n)')).toEqual([['a.png\n', 'a.png', false, false]]);
  });
  it('keeps the escapes of a computed address', async () => {
    expect(await value('url(@{a}\\62 )')).toEqual([['@{a}\\62 ', '@{a}\\62', true, false]]);
  });
  it('is computed with a variable at its start or `@{…}` anywhere', async () => {
    for (const address of ['@a', '@@a', '$a', '$a/x', '@{a}/x', 'x@{a}.png', '@m[k]']) expect(await value(`url(${address})`)).toEqual([[address, address, true, false]]);
    expect(await value('url(a@b.png)')).toEqual(plain('a@b.png'));
    expect(await value('url(a$b.png)')).toEqual(plain('a$b.png'));
  });
  it('is none where CSS takes the url() for broken', async () => {
    for (const code of ['url(a b)', 'url("a" var(--x))', 'url(var(--x))', 'url(/* c */ "a")', 'URL(a.png)']) expect(await value(code)).toEqual([]);
  });
  it('of nothing is empty', async () => {
    expect(await value('url()')).toEqual(plain(''));
    expect(await value('url("")')).toEqual(plain(''));
  });
});

describe('where the address of a Less file starts', () => {
  it('is at the quote, or at the first character in a url() without one', async () => {
    const code = '@import\n  ~"a";\nb{c: url(\n\n d.png)}';
    expect((await addresses(code)).map(({ startIndex, startPosition }) => [startIndex, startPosition.row, startPosition.column])).toEqual([
      [code.indexOf('"a'), 1, 3],
      [code.indexOf('d.png'), 4, 1],
    ]);
  });
});

describe('a long value', () => {
  it('is read in linear time', async () => {
    for (const address of ['@{a'.repeat(100000), `@{a${'[b]'.repeat(100000)}`, `a${' '.repeat(300000)}b`]) await read(`@import "${address}";`);
    await value(`url(a${' '.repeat(300000)}b)`);
  });
});

describe('the use an address gives', () => {
  const at = { startIndex: 0, startPosition: { row: 0, column: 0 } };
  const address = (written, specifier = written, computed = false) => ({ written, specifier, computed, escaped: false, ...at });
  const hint = (found, form) => lessUse(found, form, 3)?.candidates[0];

  it('names what the file writes in a `less-` form, and the decoded address in any other', () => {
    for (const form of ['less-import', 'less-inline', 'less-plugin', 'less-data-uri', 'less-image']) expect(hint(address('\\61', 'a'), form)).toEqual({ kind: 'path', specifier: '\\61', callForm: form });
    for (const form of ['style-import', 'style-from', 'style-tool', 'url', 'url-string']) expect(hint(address('\\61', 'a'), form)).toEqual({ kind: 'path', specifier: 'a', callForm: form });
    expect(lessUse(address('a'), 'url', 3)).toEqual({ candidates: [{ kind: 'path', specifier: 'a', callForm: 'url' }], kind: 'import', line: 3 });
  });
  it('is `computed` for a computed address', () => {
    expect(hint(address('@a', '@a', true), 'less-import')).toEqual({ kind: 'path', specifier: '@a', callForm: 'computed' });
  });
  it('is none for an address that names no file', () => {
    for (const written of ['', '?x=1', 'data:x', 'DATA:x']) expect(hint(address(written), 'less-import')).toBeUndefined();
    for (const form of ['url', 'url-string']) expect(hint(address('#id'), form)).toBeUndefined();
    expect(hint(address('#/a.less'), 'less-import')).toEqual({ kind: 'path', specifier: '#/a.less', callForm: 'less-import' });
  });
});

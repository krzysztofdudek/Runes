import { describe, it, expect } from '../../helpers/expect.mjs';
import { withParsedFile } from '../../helpers/tree-sitter.mjs';
import { cssText } from '../../../dist/relations/extractors/css-text.mjs';

const WANTED = new Set(['url', 'string']);

/** The value of the first `url()` or string of the sheet, in tree order; a `url()` of a custom property is a `call_expression`. */
async function value(language, code) {
  return withParsedFile(`x.${language}`, code, (tree) => {
    const queue = [tree.rootNode];
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i];
      if (WANTED.has(node.type) || (node.type === 'call_expression' && node.firstNamedChild.text === 'url')) return cssText(node);
      queue.push(...node.namedChildren);
    }
    throw new Error(`no address in ${code}`);
  });
}

const CASES = [
  ['a hex escape eats one space', String.raw`a{b:url("\61 .css")}`, 'a.css'],
  ['a hex escape eats one space and no more', 'a{b:url("\\61  b")}', 'a b'],
  ['CRLF after a hex escape counts as one', 'a{b:url("\\61\r\nb")}', 'ab'],
  ['CRLF after a hex escape counts as one in url()', 'a{b:url(a\\20\r\nb.png)}', 'a b.png'],
  ['six hex digits end an escape', String.raw`a{b:url("\000061b")}`, 'ab'],
  ['a code point that does not exist', String.raw`a{b:url("\0 \110000 ")}`, '��'],
  ['an escaped line end is removed', 'a{b:url("a\\\nb")}', 'ab'],
  ['an escaped CRLF is removed', 'a{b:url("a\\\r\nb")}', 'ab'],
  ['an escaped quote', String.raw`a{b:url("a\"b")}`, 'a"b'],
  ['spaces around a url()', 'a{b:url( a.png )}', 'a.png'],
  ['line ends around a url()', 'a{b:url(\r\n a.png\n)}', 'a.png'],
  ['an escaped space', String.raw`a{b:url(a\ b.png)}`, 'a b.png'],
  ['an escaped parenthesis', String.raw`a{b:url(a\)b)}`, 'a)b'],
  ['URL in capitals', 'a{b:URL(a.png)}', 'a.png'],
  ['a quoted url() with spaces', 'a{b:url( "a b.png" )}', 'a b.png'],
  ['a space inside', 'a{b:url(a b.png)}', undefined],
  ['a comment inside', 'a{b:url(a/*c*/.png)}', undefined],
  ['a comment after the address', 'a{b:url(a.png /*c*/)}', undefined],
  ['a comment after the string', 'a{b:url("a.png" /*c*/)}', undefined],
  ['var() inside', 'a{b:url(var(--x))}', undefined],
  ['a line end escaped outside a string', 'a{b:url(a\\\nb)}', undefined],
  ['an empty url()', 'a{b:url()}', ''],
  ['an address the grammar cuts in pieces', 'a{b:url(a.eot?#iefix)}', 'a.eot?#iefix'],
  ['a custom property', 'a{--x: url(a.eot?#iefix) }', 'a.eot?#iefix'],
  ['a quoted url() of a custom property', 'a{--x:url( "a b.png" )}', 'a b.png'],
  ['a broken url() of a custom property', 'a{--x: url(a b.png) }', undefined],
  ['a string of @import', '@import "a.css";', 'a.css'],
  ['url() of @import', '@import url(a.css) screen;', 'a.css'],
  ['a single-quoted string', "a{b:'a.png'}", 'a.png'],
];

for (const language of ['css', 'scss']) {
  describe(`cssText (${language})`, () => {
    for (const [name, code, expected] of CASES) {
      it(name, async () => {
        expect(await value(language, code)).toBe(expected);
      });
    }
    it('reads a long address in one pass', async () => {
      const long = 'a\\62 '.repeat(100_000);
      expect(await value(language, `a{b:url("${long}")}`)).toBe('ab'.repeat(100_000));
      expect(await value(language, `a{b:url(${'a'.repeat(100_000)} b)}`)).toBe(undefined);
    });
  });
}

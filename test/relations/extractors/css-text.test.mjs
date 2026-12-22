import { describe, it, expect } from '../../helpers/expect.mjs';
import { withParsedFile } from '../../helpers/tree-sitter.mjs';
import { cssAddress } from '../../../dist/relations/extractors/css-text.mjs';

const WANTED = new Set(['url', 'string']);

/** The address of the first `url()` or string of the sheet, in tree order; a `url()` of a custom property is a `call_expression`. */
async function address(language, code) {
  return withParsedFile(`x.${language}`, code, (tree) => {
    const queue = [tree.rootNode];
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i];
      if (WANTED.has(node.type) || (node.type === 'call_expression' && node.firstNamedChild.text === 'url')) return cssAddress(node, language);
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
  ['half of a surrogate pair', String.raw`a{b:url("\d83d\de00")}`, '��'],
  ['a character beyond the first plane', String.raw`a{b:url("\1f600 a\😀")}`, '😀a😀'],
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
  ['a comment after the string', 'a{b:url("a.png" /*c*/ /* ) */)}', 'a.png'],
  ['a comment after the string in a custom property', 'a{--x:url("a.png" /*c*/)}', 'a.png'],
  ['url modifiers', 'a{b:url("a.png" cross-origin(anonymous) integrity("sha384-a/b+c="))}', 'a.png'],
  ['two strings', 'a{b:url("a" "b.png")}', undefined],
  ['two strings of a custom property', 'a{--x:url("a", "b.png")}', undefined],
  ['var() after the string', 'a{b:url("a.png" var(--x))}', undefined],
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
        expect((await address(language, code))?.specifier).toBe(expected);
      });
    }
    it('reads a long address in one pass', async () => {
      const long = 'a\\62 '.repeat(100_000);
      expect((await address(language, `a{b:url("${long}")}`)).specifier).toBe('ab'.repeat(100_000));
      expect(await address(language, `a{b:url(${'a'.repeat(100_000)} b)}`)).toBe(undefined);
      // What stands behind the string, with a last sign that nothing allows there.
      for (const piece of ['/*a*/', 'a', 'a ']) expect(await address(language, `a{b:url("a.png" ${piece.repeat(20_000)}"b")}`)).toBe(undefined);
    });
    it('says where an address starts', async () => {
      const at = async (code) => {
        const { startIndex, startPosition } = await address(language, code);
        return [startIndex, startPosition.row, startPosition.column];
      };
      expect(await at('a{\n b:url( a.png )}')).toEqual([11, 1, 8]);
      expect(await at('a{b:url(\r\n\n  "a.png"\n)}')).toEqual([13, 2, 2]);
      expect(await at('\n@import "a.css";')).toEqual([9, 1, 8]);
    });
  });
}

describe('an address Sass works out', () => {
  const COMPUTED = [
    ['an interpolation', 'a{b:url(#{$a}/b.png)}', '#{$a}/b.png'],
    ['an interpolation in a string', String.raw`a{b:url( "\61#{$a}.png" )}`, String.raw`\61#{$a}.png`],
    ['quotes inside an interpolation', '@import "a#{"b"}c";', 'a#{"b"}c'],
    ['quotes inside an interpolation of url()', 'a{b:url("a#{"b"}c.png")}', 'a#{"b"}c.png'],
    ['spaces inside an interpolation', 'a{b:url(#{$a + "x"}/b.png )}', '#{$a + "x"}/b.png'],
    ['an interpolation in a custom property', 'a{--x: url(#{$a}/b.png)}', '#{$a}/b.png'],
    ['a variable', 'a{b:url($a)}', '$a'],
    ['a variable of a module', 'a{b:url(ns.$a)}', 'ns.$a'],
    ['a string and a variable', 'a{b:url("a.png" + $a)}', '"a.png" + $a'],
    ['a variable and a string', 'a{b:url($a + "b.png")}', '$a + "b.png"'],
    ['two strings', 'a{b:url("a" + "b.png")}', '"a" + "b.png"'],
    ['a function', 'a{b:url(asset("a.png"))}', 'asset("a.png")'],
  ];
  for (const [name, code, written] of COMPUTED) {
    it(name, async () => {
      const { specifier, computed } = await address('scss', code);
      expect({ specifier, computed }).toEqual({ specifier: written, computed: true });
    });
  }
  it('is not one that var() breaks', async () => {
    expect(await address('scss', 'a{b:url(var(--#{$a}))}')).toBe(undefined);
    expect(await address('scss', 'a{b:url("a.png" var(--#{$a}))}')).toBe(undefined);
  });
  it('is written in a custom property with #{} alone', async () => {
    expect(await address('scss', 'a{--x: url($a)}')).toMatchObject({ specifier: '$a', computed: false });
  });
  it('does not exist in CSS', async () => {
    for (const written of ['$a', 'a$b.png', '#{$a}/b.png']) expect(await address('css', `a{b:url(${written})}`)).toMatchObject({ specifier: written, computed: false });
    expect(await address('css', '@import "a#{$b}.css";')).toMatchObject({ specifier: 'a#{$b}.css', computed: false });
    expect(await address('css', 'a{b:url("a.png" + $a)}')).toBe(undefined);
  });
});

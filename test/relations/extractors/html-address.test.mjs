import { describe, it, expect } from '../../helpers/expect.mjs';
import { withParsedFile, parsedFile, runExtractor } from '../../helpers/tree-sitter.mjs';
import { assertLinear, counted, withinTreeSteps } from '../../helpers/work.mjs';
import { htmlAddress, srcsetAddresses } from '../../../dist/relations/extractors/html-address.mjs';
import { htmlExtractor } from '../../../dist/relations/extractors/html.mjs';

/** Runs `read` over the first attribute of `code`, in the order of the text. */
async function firstAttribute(code, read) {
  return withParsedFile('x.html', code, (tree) => {
    const queue = [tree.rootNode];
    for (let i = 0; i < queue.length; i++) {
      if (queue[i].type === 'attribute') return read(queue[i]);
      queue.push(...queue[i].namedChildren);
    }
    throw new Error(`no attribute in ${code}`);
  });
}
const address = (code) => firstAttribute(code, (node) => htmlAddress(node)?.specifier);
const srcset = (value) => firstAttribute(`<img srcset="${value}">`, (node) => srcsetAddresses(node).map((a) => a.specifier));
const uses = async (code) => (await runExtractor(htmlExtractor, 'html', '.html', code)).uses.map((u) => [u.line, u.candidates[0].callForm, u.candidates[0].specifier]);

const VALUES = [
  ['quoted', '<img src="a.png">', 'a.png'],
  ['single quotes', "<img src='a.png'>", 'a.png'],
  ['no quotes', '<img src=a.png>', 'a.png'],
  ['white space at the ends', '<img src=" \t\n a.png \f\r\n">', 'a.png'],
  ['white space written as references', '<img src="&#32;a.png&#x9;">', 'a.png'],
  ['another space is part of the address', '<img src="&nbsp;a.png">', '\u00a0a.png'],
  ['the named references', '<img src="a&amp;&lt;&gt;&quot;&apos;b">', 'a&<>"\'b'],
  ['numeric references', '<img src="re&#108;&#x2E;png">', 'rel.png'],
  ['a numeric reference without its semicolon', '<img src="re&#108.png">', 'rel.png'],
  ['named references in capitals', '<img src="a&AMP;&LT;&GT;&QUOT;b&Amp;">', 'a&<>"b&Amp;'],
  ['a named reference without its semicolon', '<img src="a&amp.b&lt/&gt-&quot&nbsp&AMP">', 'a&.b</>-"\u00a0&'],
  ['one that `=`, a letter or a digit follows stays', '<img src="a&amp=b&ampc&lt1&gtX">', 'a&amp=b&ampc&lt1&gtX'],
  ['apos needs its semicolon', '<img src="a&apos.b">', 'a&apos.b'],
  ['another named reference stays', '<img src="a&copy;b">', 'a&copy;b'],
  ['a number beyond Unicode', '<img src="a&#x110000;b&#99999999999999999999;">', 'a\ufffdb\ufffd'],
  ['zero and half a surrogate pair', '<img src="&#0;&#xD800;">', '\ufffd\ufffd'],
  ['a number of Windows-1252', '<img src="&#x80;">', '€'],
  ['no value', '<img src>', undefined],
  ['an empty value', '<img src="">', undefined],
  ['white space alone', '<img src=" &#10; ">', undefined],
];

// HTML 4.8.4.3.10: where a candidate ends and which the browser drops.
const SRCSETS = [
  ['a.png', ['a.png']],
  ['a.png 1x, b.png 2x', ['a.png', 'b.png']],
  ['a.png 100w,b.png 200w', ['a.png', 'b.png']],
  ['a.png, b.png', ['a.png', 'b.png']],
  ['a.png,b.png', ['a.png,b.png']],
  ['a.png,b.png 2x', ['a.png,b.png']],
  [' ,, a.png,,, b.png 2x,, ', ['a.png', 'b.png']],
  ['data:image/png;base64,AA== 1x, b.png 2x', ['data:image/png;base64,AA==', 'b.png']],
  ['data:,a ( , data:,b 1x, ), data:,c', ['data:,c']],
  ['a.png 1x 2x, b.png 1w 2w, c.png 1x 1w, d.png 0w, e.png -1x, f.png 2q, g.png', ['g.png']],
  ['a.png 100w 50h, b.png 50h, c.png 1.5e1x, d.png +1x, e.png .5x', ['a.png', 'c.png', 'e.png']],
  ['a.png&#32;1x&#44; b.png', ['a.png', 'b.png']],
  ['', []],
  [' , ', []],
];

describe('HTML: the addresses of an attribute', () => {
  for (const [name, code, want] of VALUES) it(name, async () => expect(await address(code)).toBe(want));
  for (const [value, want] of SRCSETS) it(`srcset ${JSON.stringify(value)}`, async () => expect(await srcset(value)).toEqual(want));

  it('an address starts where its first character is written', async () => {
    const code = '<p>\n  <img src=" &#32;\n    &#97;.png">';
    const got = await firstAttribute(code, (node) => htmlAddress(node));
    expect(got.startIndex).toBe(code.indexOf('&#97;'));
    expect(got.startPosition).toEqual({ row: 2, column: 4 });
  });

  it('each address of a srcset stands on its own line, on LF, CRLF and lone CR alike', async () => {
    for (const eol of ['\n', '\r\n', '\r']) {
      expect(await uses(['<img srcset="a.png 1x,', '  b.png 2x,', '  c.png 3x">'].join(eol))).toEqual([[1, 'page', 'a.png'], [2, 'page', 'b.png'], [3, 'page', 'c.png']]);
    }
  });

  it('a long srcset is read in linear time', async () => {
    const run = (factor) => {
      const value = 'a&amp;b.png 1x,\n'.repeat(40_000 * factor);
      return firstAttribute(`<img srcset="${value}">`, (node) => counted(() => srcsetAddresses(node)));
    };
    const full = await assertLinear(() => run(1 / 8), () => run(1));
    expect(full.value.length).toBe(40_000);
  });
});

const STEPS_PER_CHARACTER = 10;

describe('HTML: the elements that load a file', () => {
  it('src of images, scripts and frames, href of stylesheets', async () => {
    expect(await uses('<IMG SRC=a.png><script src=b.js></script><iframe src=c.html></iframe><frame src=d.html><link rel="Alternate StyleSheet" href=e.css>')).toEqual(
      [[1, 'page', 'a.png'], [1, 'page', 'b.js'], [1, 'page', 'c.html'], [1, 'page', 'd.html'], [1, 'page', 'e.css']],
    );
  });
  it('a module script has its own form', async () => {
    expect(await uses('<script type="Module" src="m.js"></script>')).toEqual([[1, 'page-module', 'm.js']]);
  });
  it('a script that does not run loads nothing', async () => {
    expect(await uses('<script type="text/template" src=a></script><script type="text/javascript; charset=utf-8" src=b></script><script language=vbscript src=c></script>')).toEqual([]);
    expect(await uses('<script type="" src=a></script><script type=" text/JavaScript " src=b></script><script language="JavaScript1.5" src=c></script>')).toEqual([[1, 'page', 'a'], [1, 'page', 'b'], [1, 'page', 'c']]);
  });
  it('a stylesheet of another type, a link of another kind and an iframe with a srcdoc load nothing', async () => {
    expect(await uses('<link rel=stylesheet type="text/less" href=a><link rel=preconnect href=b><link href=c><iframe srcdoc="" src=d></iframe>')).toEqual([]);
    expect(await uses('<link rel=stylesheet type="text/css; x=y" href=a>')).toEqual([[1, 'page', 'a']]);
  });
  it('an address that names no file of its own is no use', async () => {
    expect(await uses('<img src="#x"><img src="?x"><img src="DATA:,x"><img src="java\nscript:x"><img src=" about:blank "><img srcset="blob:x 1x">')).toEqual([]);
  });
  it('elements under an error of the tree are read', async () => {
    expect((await uses('<html><body><p><img src=a.png>')).map((u) => u[2])).toEqual(['a.png']);
  });
  const BIG = {
    'many elements and deeply nested ones': [(factor) => `${'<div>'.repeat(3000)}${'<img src=a.png>\n'.repeat(4_000 * factor)}`, 4_000],
    'one element with many attributes': [(factor) => `<img ${'a&amp;b="x" '.repeat(8_000 * factor)}src=a.png>`, 1],
    'a long srcset, its lines ended by a lone CR': [(factor) => `<img srcset="${'a&amp;b.png 1x,\r'.repeat(8_000 * factor)}">`, 8_000],
    'a long address': [(factor) => `<img src="${'&#97; %41'.repeat(16_000 * factor)}">`, 1],
  };
  for (const [name, [page, count]] of Object.entries(BIG)) {
    it(`a big page is read in linear time: ${name}`, async () => {
      const read = (code) => withParsedFile('x.html', code, (tree) => {
        const { value, steps } = counted(() => withinTreeSteps(tree.rootNode, STEPS_PER_CHARACTER * code.length, () => htmlExtractor.uses(parsedFile('x.html', code, tree, 'html'))));
        return { value: value.value, steps };
      });
      const full = await assertLinear(() => read(page(1 / 8)), () => read(page(1)));
      expect(full.value.length).toBe(count);
    });
  }
});

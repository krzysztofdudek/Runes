// What an element of a page loads, beside the catalogue cases, and that a big page is read in steps that grow with its length.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { withParsedFile, parsedFile, runExtractor } from '../../helpers/tree-sitter.mjs';
import { assertLinear, counted, withinTreeSteps } from '../../helpers/work.mjs';
import { htmlExtractor } from '../../../dist/relations/extractors/html.mjs';

const uses = async (code) => (await runExtractor(htmlExtractor, 'html', '.html', code)).uses.map((u) => u.candidates[0].specifier);
const forms = async (code) => (await runExtractor(htmlExtractor, 'html', '.html', code)).uses.map((u) => [u.candidates[0].specifier, u.candidates[0].callForm]);

const PAGES = [
  ['every word of rel that loads a file', '<link rel="apple-touch-icon-precomposed" href=a><link rel="apple-touch-startup-image" href=b><link rel=mask-icon href=c><link rel="prefetch" href=d><link rel="next PRELOAD" href=e>', ['a', 'b', 'c', 'd', 'e']],
  ['a rel that loads nothing, and no href', '<link rel="dns-prefetch" href=a><link rel=preconnect href=b><link rel=pingback href=c><link rel=unknown href=d><link rel=stylesheet>', []],
  ['the links that Less in the browser loads', '<link rel="stylesheet/less" type="text/plain" href=a><link rel="Stylesheet/Less" href=b><link rel=stylesheet type=" text/x-less; charset=utf-8" href=c><link rel="alternate stylesheet" type=TEXT/LESS href=d>', ['a', 'b', 'c', 'd']],
  ['what only looks like a link of Less', '<link type="text/less" href=a><link rel=alternate type="text/less" href=b><link rel=stylesheet type="text/lesser" href=c><link rel=stylesheet type="application/less" href=d><link rel="stylesheet/scss" href=e>', []],
  ['imagesrcset counts with preload alone', '<link rel=icon imagesrcset="a 1x"><link rel=preload imagesrcset="b 1x" href=c>', ['c', 'b']],
  ['another type stops a stylesheet and nothing else', '<link rel="preload stylesheet" type=text/plain href=a><link rel=icon type=image/png href=b>', ['a', 'b']],
  ['every name of a meta that names a file', '<meta property=og:video:url content=a><meta property=og:audio content=b><meta name=twitter:image content=c><meta name=msapplication-config content=d><meta name=msapplication-square150x150logo content=e>', ['a', 'b', 'c', 'd', 'e']],
  ['other meta elements', '<meta name=description content=a><meta property=og:url content=b><meta name=twitter:card content=c><meta name=msapplication-TileColor content=d><meta name=msapplication-config content=none><meta content=e><meta name=og:image>', []],
  ['a source outside a picture keeps its src', '<video><source src=a></video><source src=b srcset=c><picture></picture><source src=d>', ['a', 'b', 'c', 'd']],
  ['a source inside a picture keeps its srcset', '<PICTURE><source src=a srcset=b></picture>', ['b']],
  ['the drawing ends where svg is closed', '<svg><g><script src=a></script></g></svg><svg/><script src=b></script><use href=c /><image href=d />', ['b']],
  ['foreignObject holds HTML again', '<svg><foreignObject><script src=a></script><svg><script src=b></script></svg></foreignObject><script src=c></script></svg>', ['a']],
  ['elements of HTML that end a drawing', '<svg><img src=a><embed src=b></svg>', ['a', 'b']],
  ['what a drawing holds under a name of HTML loads nothing, open or closed by itself', '<svg><link rel=icon href=a><link rel=icon href=b /><video src=c poster=d /><image src=e /><section><script src=f></script></section></svg><math><use href=g /><image href=h /><object data=i></object></math>', []],
  ['the elements of math that hold HTML', '<math><mi><script src=a></script></mi><annotation-xml encoding="Text/HTML"><script src=b></script></annotation-xml><annotation-xml encoding=x><script src=c></script></annotation-xml><annotation-xml><svg><image href=d /></svg></annotation-xml><mo><svg><script src=e></script></svg></mo></math>', ['a', 'b', 'd']],
  ['the list of the standard ends a drawing, and nothing else does', '<svg><a><b><script src=a></script></b></a></svg><svg><font><script src=b></script></font><font color=red><script src=c></script></font></svg><svg></p><script src=d></script></svg><svg><foreignObject><p>x</p></foreignObject><script src=e></script></svg>', ['a', 'c', 'd']],
  ['an end tag closes the drawing nobody closed inside its element', '<a><svg><g></a><script src=a></script><div><svg></section><script src=b></script></svg></div>', ['a']],
  ['a video inside a picture keeps the src of its source', '<picture><video><source src=a></video><source src=b></picture>', ['a']],
  ['`/>` does not close an element that holds text', '<title/><img src=a></title><img src=b><svg><title/><image href=c /></svg><TEXTAREA /><img src=d></textareas></p><svg></textarea ><script src=e></script><iframe src=f /><img src=g>', ['b', 'c', 'e', 'f']],
  ['an image button, whatever the case of its type', '<input type=IMAGE src=a><input type=" image " src=b><input src=c>', ['a']],
  ['a type of white space is a type, and language is taken as written', '<script type=" " src=a></script><script type="&#32;" src=b></script><script language="javascript " src=c></script><script type src=d></script><script language="" src=e></script>', ['d', 'e']],
  ['`module` is taken as written, and a JavaScript type without the white space at its ends', '<script type=" module" src=a></script><script type=" text/javascript " src=b></script><input type="image&#32;" src=c>', ['b']],
  ['what follows `</body>` stands in the element nobody closed', '<body><svg></body></html><script src=a></script><image href=b />', ['b']],
  ['a second `=` belongs to the address', '<img src==a><img src="b=c"><img src=="d">', ['b=c']],
  ['a tag the file ends in is no element', '<img src=a><img src="b"', ['a']],
  ['raw text holds no element', '<xmp><img src=a></xmp><noembed><img src=b></noembed><noframes><img src=c></noframes><plaintext><img src=d>', []],
  ['`<` that no letter follows is text', '<p>a < img src=a> < \n img src=b></p><p>a < svg></p><script src=c></script>', ['c']],
  ['a page of errors only', '</a></b><<<>>> <div </ ="" < <img src=', []],
];

describe('HTML: what an element loads', () => {
  for (const [name, code, want] of PAGES) it(name, async () => expect(await uses(code)).toEqual(want));

  it('a named reference Runes does not read leaves the address computed, unless it stands after `?` or `#`, or lacks its `;`', async () => {
    expect(await forms('<img srcset="a&copy;b 1x, c?d&e; 2x, f#g&h; 3x, R&D.png 4x, a&amp;copy;.png 5x"><script type=module src="&num;/../i.js"></script>')).toEqual(
      [['a&copy;b', 'computed'], ['c?d&e;', 'page'], ['f#g&h;', 'page'], ['R&D.png', 'page'], ['a&copy;.png', 'page'], ['&num;/../i.js', 'computed']],
    );
  });

  const BIG = {
    '300 KB of elements': [(factor) => `${'<svg><use href=s.svg#a /></svg><picture><source srcset="a.png 1x"><img src=b.png></picture><link rel=icon href=c.ico><p>x</p>\n'.repeat(2_400 * factor)}`, 4 * 2_400],
    '3000 nested elements': [(factor) => `${'<svg><foreignObject><picture><img src=a>'.repeat(750 * factor)}${'</picture></foreignObject></svg>'.repeat(750 * factor)}`, 750],
    'drawings that HTML ends': [(factor) => `${'<svg>'.repeat(3000 * factor)}<p>${'<svg><g></p><iframe/><img src=b></iframe><img src=a>'.repeat(3000 * factor)}`, 3000],
    'end tags that close nothing': [(factor) => `${'<svg>'.repeat(3000 * factor)}${'</picture></desc>'.repeat(3000 * factor)}<img src=a>`, 1],
  };
  for (const [name, [page, count]] of Object.entries(BIG)) {
    it(`a big page is read in linear time: ${name}`, async () => {
      const read = (code) => withParsedFile('x.html', code, (tree) => {
        const { value, steps } = counted(() => withinTreeSteps(tree.rootNode, 10 * code.length, () => htmlExtractor.uses(parsedFile('x.html', code, tree, 'html'))));
        return { value: value.value, steps };
      });
      const full = await assertLinear(() => read(page(1 / 8)), () => read(page(1)));
      expect(full.value.length).toBe(count);
    });
  }
});

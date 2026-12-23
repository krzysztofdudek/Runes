import { describe, it, expect } from '../../helpers/expect.mjs';
import { withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { assertLinear, counted, SMALL } from '../../helpers/work.mjs';
import { lessUrlUses } from '../../../dist/relations/extractors/less-urls.mjs';

const read = (code, fn) => withParsedFile('a/x.less', code, (tree) => fn(parsedFile('a/x.less', code, tree, 'less')));
/** Each use as `line form specifier`. */
const uses = (code) => read(code, (file) => lessUrlUses(file).map((dep) => `${dep.line} ${dep.candidates[0].callForm} ${dep.candidates[0].specifier}`));
const table = (cases) => {
  for (const [name, code, expected] of cases) it(name, async () => expect(await uses(code)).toEqual(expected));
};

describe('url() in a Less file', () => {
  table([
    ['in a property, a variable, a map and a detached ruleset', '@a: url(a.png);\n@m: { k: url(b.png); };\n@d: { .x { p: url(c.png) } };\n.y { p: url(d.png) !important }', ['1 url a.png', '2 url b.png', '3 url c.png', '4 url d.png']],
    ['in the arguments of a call and in a default', '.m(url(a.png));\n#ns.m(@x: url(b.png));\n.n(@p: url(c.png)) {}', ['1 url a.png', '2 url b.png', '3 url c.png']],
    ['under a function, two in one value, several lines', '.a { p: f(url(a.png)) url("b.png"),\n url(\n c.png\n ) }', ['1 url a.png', '1 url b.png', '3 url c.png']],
    ['with a merge and in a property made by interpolation', '.a { p+: url(a.png); q+_: url(b.png); @{n}: url(c.png) }', ['1 url a.png', '1 url b.png', '1 url c.png']],
    ['not in a selector, a condition, a guard or a namespace', 'a[href^="url(a)"] {}\n@media (min-width: url(b)) {}\n@supports (p: url(c)) {}\n@namespace svg url(d);\n.m() when (iscolor(url(e))) {}', []],
    ['not in an @import, a plugin or a string', '@import url(a.less);\n.a { p: "url(b.png)"; q: e("url(c.png)") }', []],
    ['in a string behind ~ that is one url(), which Less writes without the quotes', '.a { p: ~"url(a.png)"; q: ~\'url("b.png")\';\n r: e(~" url( \'c.png\' ) "); s: ~"url(@2x.png)" }', ['1 url a.png', '1 url b.png', '2 url c.png', '2 url @2x.png']],
    ['behind ~ with a variable, computed', '.a { p: ~"url(@{d}/a.png)"; q: ~\'url("@{d}/b.png")\'; --x: ~"url(c.png)" }', ['1 computed @{d}/a.png', '1 computed @{d}/b.png', '1 computed c.png']],
    ['not behind ~ when the string is more than one url(), or one that names nothing', '.a { p: ~"url(a.png) no-repeat"; q: ~"url(a.png), url(b.png)"; r: ~"url(\'a.png\') x url(\'b.png\')"; s: ~"x url(a.png)"; t: ~"url(a b.png)"; u: ~"url()"; v: ~"url(data:x)"; w: ~"url(#g)"; y: ~"URL(a.png)" }', []],
    ['not behind ~ in a guard or a selector', '.m() when (~"url(a.png)" = 1) {}\n@media screen and (x: ~"url(b.png)") {}', []],
    ['not where it names no file, or is broken', '.a { p: url(#g); q: url(?x); r: url(); s: url(data:x); t: url(a b); u: URL(c) }', []],
    ['of a variable, computed', '.a { p: url(@a); q: url($b); r: url("@{d}/c.png") }', ['1 computed @a', '1 computed $b', '1 computed @{d}/c.png']],
    ['behind ~, which Less writes out as a url', '.a { p: url(~"a.png") }', ['1 url a.png']],
    ['escapes read as in CSS', '.a { p: url("\\61 .png") }', ['1 url a.png']],
    ['in a custom property, relative only there', '.a { --x: url(a.png); --y: url(/b.png); --z: url(~p/c.png); --w: url(https://x/d); --v: url(#e) }', ['1 computed a.png', '1 url /b.png', '1 url ~p/c.png', '1 url https://x/d']],
    ['in initial-value', '@property --x { initial-value: url(a.png); }\n.b { p: url(b.png) }', ['1 computed a.png', '2 url b.png']],
    ['not where the address holds a name of @value, which the tool replaces', '@value a: red;\n@value b, c as d from "./v.css";\n.x { p: url(./a.png) url(d.png); q: image-set("a.png" 1x); r: ~"url(a.svg)"; s: url(c.png) }', ['3 url c.png']],
    ['not turned into text or dropped by a function', '.a { p: e(url(a.png)) isurl(url(b.png)) length(url(c.png) url(d.png)) escape(~"url(f.png)") ISDEFINED(url(g.png)); q: %("%s", url(h.png)); r: replace("x", "x", url(i.png)); s: replace("x", url(j.png), "y"); t: %(\'%s\', ~"url(k.png)") x }', []],
    ['where the function may write a url()', '@v: %("%s", url(a.png));\n@f: ~"%s";\n.a { p: %(~"%s", url(b.png)); q: e(%("%s", url(c.png))); r: %(@f, url(d.png)); s: replace(~"x", "x", url(e.png)); t: e(~"url(f.png)"); u: extract(url(g.png), 1); w: if((true), url(h.png)); x: min(url(i.png)); y: -x-e(url(j.png)) }', ['1 url a.png', '3 url b.png', '3 url c.png', '3 url d.png', '3 url e.png', '3 url f.png', '3 url g.png', '3 url h.png', '3 url i.png', '3 url j.png']],
    ['under a broken block', '.a { p: url(a.png)\n', ['1 url a.png']],
  ]);
});

describe('image-set() and src() in a Less file', () => {
  table([
    ['bare strings, and url() among them', '.a { p: image-set("a.png" 1x, url(b.png) 2x, "c.png" type("image/png")) }', ['1 url-string a.png', '1 url-string c.png', '1 url b.png']],
    ['a vendor prefix', '.a { p: -webkit-image-set("a.png" 1x) }', ['1 url-string a.png']],
    ['src() with a string and modifiers', '.a { p: src("a.png" integrity("x")); q: src("b.png" "c.png"); r: src("d.png" var(--x)) }', ['1 url-string a.png']],
    ['not behind ~, which Less writes without quotes', '.a { p: image-set(~"a.png" 1x); q: src(~"b.png") }', []],
    ['computed, and relative in a custom property', '.a { p: image-set("@{d}/a.png" 1x); --x: image-set("b.png" 1x) }', ['1 computed @{d}/a.png', '1 computed b.png']],
    ['not in a selector or a condition', '@supports (p: image-set("a.png" 1x)) {}', []],
  ]);
});

describe('a long sheet', () => {
  const sizes = [
    ['of one value', (n) => `.a { p: ${'url(a.png), '.repeat(n)}url(b) }`],
    ['of many declarations', (n) => `.a {\n${'p: url(a.png);\n'.repeat(n)}}`],
    ['of custom properties', (n) => `.a {\n${'--p: url(a.png);\n'.repeat(n)}}`],
    ['of one url() in another', (n) => `.a { p: ${'url('.repeat(n)}a${')'.repeat(n)} }`],
    ['of nested blocks', (n) => `${'.a { p: url(a); '.repeat(n)}${'}'.repeat(n)}`],
  ];
  for (const [name, make] of sizes) {
    it(`is read once: ${name}`, async () => {
      const run = (n) => read(make(n), (file) => counted(() => lessUrlUses(file).length));
      await assertLinear(() => run(1000 * SMALL), () => run(1000));
    });
  }
});

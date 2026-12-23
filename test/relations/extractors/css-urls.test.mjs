import { describe, it, expect } from '../../helpers/expect.mjs';
import { withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { assertLinear, cheapest, cpu, SMALL, withinTextSteps, withinTreeSteps } from '../../helpers/work.mjs';
import { listedFileView } from '@chrisdudek/runes/relations';
import { cssExtractor } from '../../../dist/relations/extractors/css.mjs';
import { cssUrlUses } from '../../../dist/relations/extractors/css-urls.mjs';
import { resolveCssUrl } from '../../../dist/relations/extractors/css-url-resolve.mjs';
import { makeStyleProject } from '../../../dist/relations/extractors/style-project.mjs';
import { makeTsResolveDeps } from '../../../dist/relations/extractors/typescript-resolve.mjs';

const read = (code, fn, path = 'a/x.css', language = 'css') => withParsedFile(path, code, (tree) => fn(parsedFile(path, code, tree, language)));
const uses = (code) => read(code, (file) => cssUrlUses(file).map((dep) => `${dep.candidates[0].callForm} ${dep.candidates[0].specifier}`));

describe('the addresses in values', () => {
  const CASES = [
    ['a declaration with no space and no ;', '.a{background:url(a.png)}', ['url a.png']],
    ['a keyword in capitals', '.a { x: URL( "a.png" ) }', ['url a.png']],
    ['url modifiers and a comment after the string', '.a { x: url("a.png" integrity("x")); y: url("b.png" /* c */) }', ['url a.png', 'url b.png']],
    ['image-set() with url() and strings', '.a { x: image-set(url(a.png) 1x, "b.png" 2x) }', ['url-string b.png', 'url a.png']],
    ['image-set() with a prefix and one string', '.a { x: -webkit-image-set("a.png") }', ['url-string a.png']],
    ['type() in image-set()', '.a { x: image-set("a.png" type("image/png")) }', ['url-string a.png']],
    ['a comment before a string of image-set()', '.a { x: image-set(/* c */ "a.png" 1x) }', ['url-string a.png']],
    ['src() with var()', '.a { x: src("a.png" var(--q)) }', []],
    ['a string of another function', '.a { x: local("a.png") format("woff"); y: image("b.png") }', []],
    ['an address over lines', '.a { x: url(\n  a.png\n  ) }', ['url a.png']],
    ['a line end escaped in a string', '.a { x: url("a\\\nb.png") }', ['url ab.png']],
    ['CSS escapes', '.a { x: url(\\61 .png) }', ['url a.png']],
    ['@property', '@property --p { syntax: "<url>"; initial-value: url(a.png); inherits: false }', ['computed a.png']],
    ['@property from the root', '@property --p { syntax: "<url>"; INITIAL-VALUE: url(/a.png); inherits: false }', ['url /a.png']],
    ['a custom property', '.a { --i: url(a.png) }', ['computed a.png']],
    ['a custom property from the root, a home, a scheme', '.a { --i: url(/a.png); --j: url(~a/b.png); --k: url(https://a.test/a.png) }', ['url /a.png', 'url ~a/b.png', 'url https://a.test/a.png']],
    ['a custom property with a string of image-set()', '.a { --i: image-set("a.png" 1x) }', ['computed a.png']],
    ['nothing to name', '.a { x: url(); y: url(""); z: url(DATA:,a); w: url(#a); v: url(?a) }', []],
    ['an @import is not a value', '@import url(a.css);', []],
    ['@-moz-document', '@-moz-document url(a.css) {}', []],
    ['an at-rule that is no declaration', '@foo url(a.png);', []],
    ['a // between rules', '// x\n.a { x: url(a.png) }\n.b { x: url(b.png) }', ['url b.png']],
  ];
  for (const [name, code, expected] of CASES) it(name, async () => expect(await uses(code)).toEqual(expected));

  it('gives the line the address starts on', async () => {
    expect(await read('.a {\n x: url(\n  a.png\n ) }', (file) => cssUrlUses(file).map((dep) => dep.line))).toEqual([3]);
  });

  it('reads a .scss file wherever the tree shows a value, and works nothing out', async () => {
    const uses = await read('// n\n.a { b: { c: url(a.png) } d: url($p); e: url("#{$q}"); f: url("data:x,#{$r}"); }\n$v: url(v.png);\n@function f() { @return url(r.png); }\n@supports (x: url(s.png)) {}', (file) => cssUrlUses(file), 'a/x.scss', 'scss');
    expect(uses.map((use) => `${use.line} ${use.candidates[0].callForm} ${use.candidates[0].specifier}`)).toEqual(['2 url a.png', '2 computed $p', '2 computed #{$q}', '3 url-value v.png', '4 url-value r.png']);
  });

  const forms = async (code) => (await read(code, (file) => cssUrlUses(file), 'a/x.scss', 'scss')).map((use) => `${use.candidates[0].callForm} ${use.candidates[0].specifier}`);
  it('reads every place where Sass holds a value beside a property', async () => {
    expect(await forms('$x: url(a) 0 0, image-set(url(b) 1x, "c" 1x);\n$m: (k: url(d), l: (n: url("e"))) !default;')).toEqual(['url-value a', 'url-string c', 'url-value-nested b', 'url-value d', 'url-value e']);
    expect(await forms('@mixin m($u: url(a)) { b: $u; $l: url(b); @content(url(c)); }\n@function f($u: url(d)) { @if $u { @return (k: url(e)); } @return none; }')).toEqual(['url-value a', 'url-value b', 'url-value-nested c', 'url-value d', 'url-value e']);
    expect(await forms('.a { @include m(url(a), $u: url(b)) { c: url(c); } @include n(url(d)) using ($v: url(e)) { f: url(f); } }')).toEqual(['url-value-nested a', 'url-value b', 'url c', 'url-value-nested d', 'url-value e', 'url f']);
    expect(await forms('@use "x" with ($u: url(a), $v: $w);\n@forward "y" with ($u: url(b) !default);\n@each $k, $u in (a: url(c)) { .b { d: url(d); } }')).toEqual(['url-value a', 'url-value b', 'url-value c', 'url d']);
    expect(await forms('@debug url(a); @warn url(b); @if $x == url(c) { }\n$y: "url(d)"; // $z: url(e)\n$n: url(#f) url(data:g);')).toEqual([]);
  });
  it('tells the texts apart by which a tool of Sass finds a url()', async () => {
    expect(await forms('.a { b:url(a),url( "b" ) /**/url(c); d: f(url(d)); e: URL(e) url("f" /* g */) url("h\\"i") url("j\\2e k"); }')).toEqual(['url a', 'url b', 'url-nested c', 'url-nested d', 'url-string e', 'url-string f', 'url-string h"i', 'url j.k']);
  });

  const TEXTS = {
    'many declarations': (n) => '.a { x: url(a.png) }\n'.repeat(n),
    'one value with many addresses': (n) => `.a { x: ${'url(a.png), '.repeat(n)}url(a.png) }`,
    'one image-set() with many strings': (n) => `.a { x: image-set(${'"a.png" 1x, '.repeat(n)}"a.png" 1x) }`,
    'an embedded image and an address after it': (n) => `.a { x: url("data:image/png;base64,${'QUJD'.repeat(n)}"), url(data:,${'QUJD'.repeat(n)}); y: url(a.png) }`,
    'one url( that nobody closes': (n) => `.a { x: url(${'a.png; } .b { y: z } '.repeat(n)}`,
    'many url( that nobody closes': (n) => '.a { x: url("a.png; }\n'.repeat(n),
    'functions inside functions': (n) => `.a { x: ${'f('.repeat(n / 8)}url(a.png)${')'.repeat(n / 8)} }`,
  };
  for (const [name, make] of Object.entries(TEXTS)) {
    it(`is read in linear time: ${name}`, async () => {
      const run = (n) => read(make(n), (file) => cheapest(() => cpu(() => cssExtractor.uses(file).length)));
      await assertLinear(() => run(8000 * SMALL), () => run(8000));
    });
    it(`takes no more tree steps than the sheet has characters: ${name}`, async () => {
      const code = make(8000);
      await read(code, (file) => withinTreeSteps(file.tree.rootNode, code.length, () => cssUrlUses(file)));
    });
    it(`reads the text a few times over at most: ${name}`, async () => {
      const code = make(8000);
      await read(code, (file) => withinTextSteps(8 * code.length, () => cssUrlUses(file)));
    });
  }
});

describe('the file an asset address names', () => {
  const answer = (files, specifier, callForm = 'url') => {
    const view = listedFileView(Object.keys(files), (p) => files[p]);
    const packages = makeTsResolveDeps(view);
    return resolveCssUrl({ specifier, fromFile: 'src/m.css', language: 'css', callForm }, { files: view, packages, project: makeStyleProject(view, packages) });
  };

  it('adds no ending and takes no folder', () => {
    expect(answer({ 'src/a.css': '', 'src/b/index.css': '' }, './a')).toEqual({ miss: 'unfollowed' });
    expect(answer({ 'src/b/index.css': '' }, './b')).toEqual({ miss: 'unfollowed' });
  });

  it('asks an alias before the root for /a.png under webpack and public/ first under Vite', () => {
    const alias = "const path = require('path'); module.exports = { resolve: { alias: { '/img': path.resolve(__dirname, 'other') } } };";
    const files = { 'webpack.config.js': alias, 'img/a.png': '', 'other/a.png': '' };
    expect(answer(files, '/img/a.png')).toEqual({ file: 'other/a.png' });
    const vite = { 'vite.config.js': 'export default {};', 'public/img/a.png': '', 'img/a.png': '' };
    expect(answer(vite, '/img/a.png')).toEqual({ file: 'public/img/a.png' });
    expect(answer({ ...vite, 'webpack.config.js': 'module.exports = {};' }, '/img/a.png')).toEqual({ miss: { split: ['img/a.png', 'public/img/a.png'] } });
  });

  it('reads `exports` with the conditions each tool holds for a url(), in each mode', () => {
    const exported = (conditions, config = {}) => answer({ ...config, 'ui/package.json': JSON.stringify({ name: 'ui', exports: { './i.png': conditions } }), 'ui/x.png': '', 'ui/d.png': '' }, 'ui/i.png');
    const vite = { 'vite.config.js': 'export default {};' };
    const webpack = { 'webpack.config.js': 'module.exports = {};' };
    expect(exported({ style: './x.png', default: './d.png' })).toEqual({ file: 'ui/d.png' });
    expect(exported({ import: './x.png', default: './d.png' }, vite)).toEqual({ file: 'ui/x.png' });
    expect(exported({ import: './x.png', default: './d.png' }, webpack)).toEqual({ file: 'ui/d.png' });
    expect(exported({ import: './x.png', webpack: './x.png', default: './d.png' })).toEqual({ file: 'ui/x.png' });
    expect(exported({ import: './d.png', webpack: './x.png', default: './d.png' })).toEqual({ miss: { split: ['ui/d.png', 'ui/x.png'] } });
    expect(exported({ development: './x.png', default: './d.png' }, vite)).toEqual({ miss: { split: ['ui/d.png', 'ui/x.png'] } });
    expect(exported({ webpack: './x.png' }, vite)).toEqual({ miss: 'unfollowed' });
  });

  it('asks an alias before a folder under webpack alone, unlike for an @import', () => {
    const files = { 'webpack.config.js': "const path = require('path'); module.exports = { resolve: { alias: { part: path.resolve(__dirname, 'other') } } };", 'src/part/i.png': '', 'other/i.png': '' };
    expect(answer(files, 'part/i.png')).toEqual({ file: 'other/i.png' });
    delete files['other/i.png'];
    expect(answer(files, 'part/i.png')).toEqual({ miss: 'unfollowed' });
  });
});

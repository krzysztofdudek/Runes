// What the SCSS extractor reads of Sass's own loads: which address, on which line, in which form. Where the files lead is the resolver's, in scss-resolve.test.mjs and the catalogue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scssExtractor } from '../../../dist/relations/extractors/scss.mjs';
import { runExtractor, withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { assertLinear, counted, withinTreeSteps } from '../../helpers/work.mjs';

const loads = async (code) => (await runExtractor(scssExtractor, 'scss', '.scss', code)).uses
  // The plain CSS `@import` and `url()` the extractor reads beside them are css.test.mjs's and css-urls.test.mjs's.
  .filter((use) => /^(?:sass-|computed)/.test(use.candidates[0].callForm))
  .map((use) => `${use.line} ${use.candidates[0].callForm} ${use.candidates[0].specifier}`);
const META = '@use "sass:meta";\n';
const afterMeta = async (code) => (await loads(META + code)).slice(1);

test('@use and @forward give the address with its escapes read', async () => {
  assert.deepEqual(await loads('@use "a";\n@forward \'b\' hide $x;\n@use "..\\\\lib\\\\\\61";\n@use ""; @use url(c);'), ['1 sass-use a', '2 sass-use b', '3 sass-use ..\\lib\\a']);
});

test('an address Sass would work out is computed, as it is written', async () => {
  assert.deepEqual(await loads('@use "a/#{$t}";\n@import "b#{$t}";\n@import "c\\23{d}";'), ['1 computed a/#{$t}', '2 computed b#{$t}', '3 computed c#{d}']);
});

test('each item of an @import list is judged by itself', async () => {
  assert.deepEqual(await loads('@import "a" screen, "b", "c" layer(x), "d.css", url(e), "http://f", "https://g", "//h",\n  "i" /* j */, // k\n  "l" #{$m}, "m" supports(display: flex), ".css";'), ['1 sass-import b', '2 sass-import i', '3 sass-import .css']);
});

test('@import counts in a rule, in @media and without its last semicolon', async () => {
  assert.deepEqual(await loads('.a { @import "b" }\n@media screen { @import "c"; }\n@Import "d"; @IMPORT "e";\n@import "f"'), ['1 sass-import b', '2 sass-import c', '4 sass-import f']);
});

test('an item with something after it that the grammar leaves outside the statement is no load', async () => {
  assert.deepEqual(await loads('@import "a"\n.b {}'), []);
});

test('load-css and load count under the names sass:meta has', async () => {
  assert.deepEqual(await afterMeta('@include meta.load-css("a", $with: (x: 1));\n@include meta.load_css($with: (), $url: "b");\n$c: meta.load("c");\n@include other.load-css("d");\n@include load-css("e");\n@include meta.load("f");\n$g: meta.load-css("g");'), ['2 sass-use a', '3 sass-use b', '4 sass-use c']);
  assert.deepEqual((await loads('@use "sass:meta" as *;\n@function load($u) { @return 1; }\n$a: load("b");\n@include load-css("c");')).slice(1), ['4 sass-use c']);
  assert.deepEqual((await loads('@use "sass:meta" as *;\n@mixin load_css($u) {}\n@include load-css("a");')).slice(1), []);
  assert.deepEqual(await loads('@forward "sass:meta";\n@include meta.load-css("a");'), ['1 sass-use sass:meta']);
});

test('an address of load-css that the file does not settle is computed', async () => {
  assert.deepEqual(await afterMeta('@include meta.load-css($n);\n@include meta.load-css($url: "a" + $b);\n@include meta.load-css($args...);\n@include meta.load-css();'), ['2 computed $n', '3 computed "a" + $b', '4 computed $args...']);
});

test('text that only looks like a load is none', async () => {
  const code = ['/* a', '@import "a";', '*/', "%p { content: \"@use 'a';\"; }", ".b { c: \"x\\", "@import 'a';\"; }", ".d { --e: @import \"a\"; }", ".f { g: url(//h/i) } // @use \"a\";", '@import "z";'];
  assert.deepEqual(await loads(code.join('\n')), ['9 sass-import z']);
});

test('the styles of a component keep the lines of the component', async () => {
  const component = '<template>\n  <p>@import "no"</p>\n</template>\n<style lang="scss">@use "a"; @use "sass:meta" as m;\n  @import "b",\n    "c";\n.x { @include m.load-css("d"); }\n</style>\n';
  const [start, end] = [component.indexOf('@use'), component.indexOf('</style>')];
  const blank = (text) => text.replace(/[^\r\n]/g, ' ');
  for (const lineEnd of ['\n', '\r\n', '\r']) {
    const view = blank(component.slice(0, start)) + component.slice(start, end) + blank(component.slice(end));
    assert.deepEqual(await loads(view.replaceAll('\n', lineEnd)), ['4 sass-use a', '4 sass-use sass:meta', '5 sass-import b', '6 sass-import c', '7 sass-use d']);
  }
});

const STEPS_PER_CHARACTER = 10;
const read = (code) => withParsedFile('x.scss', code, (tree) => {
  const { value, steps } = counted(() => withinTreeSteps(tree.rootNode, STEPS_PER_CHARACTER * code.length, () => scssExtractor.uses(parsedFile('x.scss', code, tree, 'scss'))));
  return { value: value.value, steps };
});

const SHEETS = {
  'one long list': [(n) => `@import ${'"a", /* c */ "b" screen, '.repeat(n)}"z";`, (n) => 2 * n + 1],
  'many addresses and names of @value': [(n) => `${'@value v: w;\n.a { b: { c: url(a.png) } d: image-set("b.png" 1x) }\n@import url(c);\n'.repeat(n)}`, (n) => 3 * n],
  'properties nested in each other': [(n) => `.a { ${'b: { c: url(a.png); '.repeat(n)}${'}'.repeat(n)} }`, (n) => n],
  'many url() in variables and maps': [(n) => '$x: url(a.png);\n$m: (k: url(b.png), l: (n: url(c.png)));\n@include m(url(d.png)) { }\n'.repeat(n), (n) => 4 * n],
  'one map with many url()': [(n) => `$m: (${'k: url(a.png), '.repeat(n)});`, (n) => n],
  'a map nested deep': [(n) => `$m: ${'(k: '.repeat(n)}url(a.png)${')'.repeat(n)};`, () => 1],
  'one long value': [(n) => `$x: url(${'a'.repeat(25 * n)}.png) ${'b '.repeat(n)};\n@import "${'c'.repeat(25 * n)}.css";`, () => 2],
  'many statements': [(n) => `@use "sass:meta";\n${'@use "a";\n@include meta.load-css("b", $n...);\n'.repeat(n)}`, (n) => 2 * n + 1],
  'one call with many arguments': [(n) => `@use "sass:meta";\n@include meta.load-css(${'$a: 1, '.repeat(n)}$url: "a");`, () => 2],
  'comments before the end of an item': [(n) => `@import "a"${' /* c */'.repeat(n)};`, () => 1],
};
for (const [name, [sheet, count]] of Object.entries(SHEETS)) {
  test(`a long sheet is read in linear time: ${name}`, async () => {
    const full = await assertLinear(() => read(sheet(125)), () => read(sheet(1000)));
    assert.equal(full.value.length, count(1000));
  });
}

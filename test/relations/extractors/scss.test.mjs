// What the SCSS extractor reads of Sass's own loads: which address, on which line, in which form. Where the files lead is the resolver's, in scss-resolve.test.mjs and the catalogue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scssExtractor } from '../../../dist/relations/extractors/scss.mjs';
import { runExtractor, withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { assertLinear, cpu } from '../../helpers/work.mjs';

const loads = async (code) => (await runExtractor(scssExtractor, 'scss', '.scss', code)).uses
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

const read = (code) => withParsedFile('x.scss', code, (tree) => cpu(() => scssExtractor.uses(parsedFile('x.scss', code, tree, 'scss'))));

test('a long sheet of loads is read in linear time', async () => {
  const sheet = (n) => `@use "sass:meta";\n@import ${'"a", /* c */ "b" screen, '.repeat(n)}"z";\n${'@use "a";\n@include meta.load-css("b", $n...);\n'.repeat(n)}`;
  const full = await assertLinear(() => read(sheet(500)), () => read(sheet(4000)));
  assert.equal(full.value.length, 12002);
});

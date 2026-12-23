import { describe, it, expect } from '../../helpers/expect.mjs';
import { withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { assertLinear, cheapest, cpu, SMALL, withinTreeSteps } from '../../helpers/work.mjs';
import { listedFileView } from '@chrisdudek/runes/relations';
import { cssExtractor } from '../../../dist/relations/extractors/css.mjs';
import { cssDropped } from '../../../dist/relations/extractors/css-dropped.mjs';
import { resolveCssPath } from '../../../dist/relations/extractors/css-resolve.mjs';
import { makeStyleProject } from '../../../dist/relations/extractors/style-project.mjs';
import { makeTsResolveDeps } from '../../../dist/relations/extractors/typescript-resolve.mjs';

const read = (code, fn, path = 'a/x.css', language = 'css') => withParsedFile(path, code, (tree) => fn(parsedFile(path, code, tree, language)));
const uses = (code) => read(code, (file) => cssExtractor.uses(file).map((dep) => dep.candidates[0].specifier));

/** The addresses of the `url()`s of the sheet that the browser keeps. */
const kept = (code) =>
  read(code, (file) => {
    const dropped = cssDropped(file);
    return file.tree.rootNode.descendantsOfType(['url', 'call_expression']).filter((node) => /^url\(/.test(node.text) && !dropped(node)).map((node) => node.text.slice(4, -1));
  });

describe('@import as a browser takes it', () => {
  const CASES = [
    ['comments of HTML at the level of the sheet', '<!-- @import "a.css"; -->', ['a.css']],
    ['@supports-condition before it', '@supports-condition --s { (a: b) }\n@import "a.css";', ['a.css']],
    ['a list of media', '@import "a.css" screen, print;\n@import "b.css";', ['a.css', 'b.css']],
    ['a // in the address', '@import url(x//a.css);\n@import "y//b.css";', ['x//a.css', 'y//b.css']],
    ['a // in a comment', '/* // */\n@import "a.css";', ['a.css']],
    ['a // after the address', '@import "a.css" // why\n;\n@import "b.css";', ['b.css']],
    ['a // before the address', '@import // why\n"a.css";', []],
    ['an apostrophe in a // comment', "// don't\n@import \"a.css\";\n.a{}\n@import \"b.css\";", []],
    ['a layer statement after the last one', '@import "a.css";\n@layer q;', ['a.css']],
    ['two with no ; between them', '@import "a.css"\n@import "b.css";', []],
    ['a rule after it with no ; between them', '@import "a.css"\n@layer x;\n@import "b.css";', ['b.css']],
    ['a layer statement after one with a broken condition', '@import "a.css", "b.css";\n@layer x;\n@import "c.css";', []],
    ['what is no media after the address', '@import "a.css" );\n@import "b.css" !x;\n@import "c.css" 1;\n@import "d.css" -;\n@import "e.css";', ['e.css']],
    ['a layer, a condition and media after the address', '@import "a.css" layer(x.y) supports(display: grid) screen and (width >= 1px), print;\n@import "b.css" --wide;', ['a.css', 'b.css']],
    ['a keyword written with an escape', '@m\\65 dia all {}\n@import "a.css";', []],
    ['something before the address', '@import screen "a.css";', []],
    ['a block', '@import "a.css" {}', []],
    ['a ; before the first', ';\n@import "a.css";', []],
    ['@keyframes with a prefix', '@-webkit-keyframes k {}\n@import "a.css";', []],
    ['@custom-media', '@custom-media --s (width < 1px);\n@import "a.css";', []],
    ['a string that holds braces', '@charset "}{";\n@import "a.css";', ['a.css']],
    ['an error after it', '@import "a.css";\n}\n.a{}\n@import "b.css";', ['a.css']],
    ['src() with var()', '@import src("a.css" var(--x));', []],
    ['a query alone', '@import "?v=1";', []],
  ];
  for (const [name, code, expected] of CASES) it(name, async () => expect(await uses(code)).toEqual(expected));

  it('takes from a .scss file what Sass leaves at the top of the sheet', async () => {
    const code = '.x {}\n@import "a.css", "b", url(c), "d" screen;\n@Import "e.css";\n.a { @import url(f); }\n@media screen { @import "g.css"; }\n@import "#{$h}.css", url($i);';
    const uses = await read(code, (file) => cssExtractor.uses(file), 'a/x.scss', 'scss');
    expect(uses.map((use) => `${use.line} ${use.candidates[0].callForm} ${use.candidates[0].specifier}`)).toEqual(['2 style-import-css a.css', '2 style-import c', '2 style-import d', '6 computed #{$h}.css', '6 computed $i']);
  });
  it('tells an @import that Vite moves back to a partial from the others', async () => {
    const forms = async (code) => (await read(code, (file) => cssExtractor.uses(file), 'a/_x.scss', 'scss')).map((use) => `${use.candidates[0].callForm} ${use.candidates[0].specifier}`);
    for (const code of ['"b.css"', "'b.css' screen", 'url(b.css)', 'url(b.css ) layer(x)', 'url("b.css") /* c */', '\n  "b.css"', '"b.css", "c"']) expect([code, (await forms(`@import ${code};`))[0]]).toEqual([code, 'style-import-css b.css']);
    for (const code of [' url( "b.css")', ' /* c */ "b.css"', '"b.css"', ' URL(b.css)', ' src("b.css")', ' "d", "b.css"']) expect([code, (await forms(`@import${code};`)).pop().replace('sass-import d', '')]).toEqual([code, 'style-import b.css']);
    for (const address of ['b.css?x=1', 'b.css#x', 'b.scss', 'b.CSS']) expect(await forms(`@import url("${address}");`)).toEqual([`style-import ${address}`]);
    expect(await forms('@import url(c.css), url(b.css);\n@reference "b.css";')).toEqual(['style-import-css c.css', 'style-import b.css', 'style-import b.css']);
  });
});

describe('what a browser throws away, asked about any node', () => {
  const CASES = [
    ['// between rules takes the next rule', '.a{b:url(1)}\n// n\n.b{b:url(2)}\n.c{b:url(3)}', ['1', '3']],
    ['// in a block takes up to the ;', '.a{\n// n\nb:url(1);\nc:url(2)}', ['2']],
    ['// right after {', '.a{ // n\nb:url(1); c:url(2)}', ['2']],
    ['// takes a closed block', '.a{ // n\n.b{c:url(1)} d:url(2)}', ['2']],
    ['// inside the value takes the declaration', '.a{b:url(1) // n\n; c:url(2)}', ['2']],
    ['// does not leave the block', '.a{ // n\n}\n.b{c:url(1)}', ['1']],
    ['an error at the level of the sheet takes the next block', '}\n.a{b:url(1)}\n.b{b:url(2)}', ['2']],
    ['an @import in a block', '.a{@import url(1); b:url(2)}', ['2']],
  ];
  for (const [name, code, expected] of CASES) it(name, async () => expect(await kept(code)).toEqual(expected));
});

describe('the file beside the sheet', () => {
  const files = listedFileView(['a/b.css', 'a/c', 'a/c.css', 'a/d.e.css', 'a/f g.css', 'a/_h.css', 'a/index.css', 'a/x.css', 'a/i/j.css'], () => '');
  const packages = makeTsResolveDeps(files);
  const project = makeStyleProject(files, packages);
  const answer = (specifier, deps = {}) => resolveCssPath({ specifier, fromFile: 'a/x.css', language: 'css', callForm: 'style-import' }, { files, packages, project, ...deps });
  const unfollowed = { miss: 'unfollowed' };
  const outside = { miss: 'outside' };
  const CASES = [
    ['the very file before the ending', './c', { file: 'a/c' }],
    ['the ending added', 'd.e', { file: 'a/d.e.css' }],
    ['a folder of the path', './i/j', { file: 'a/i/j.css' }],
    ['percent-encoding', 'f%20g.css?x#y', { file: 'a/f g.css' }],
    ['a % that encodes nothing', './100%.css', unfollowed],
    ['an encoding that is no text', './%ff.css', unfollowed],
    ['an encoded separator', './i%2Fj.css', unfollowed],
    ['no _ is added', './h', unfollowed],
    ['another case', './B.css', unfollowed],
    ['a folder', './i', unfollowed],
    ['a file named as a folder', './b.css/', unfollowed],
    ['a pattern', './*.css', unfollowed],
    ['an address from the root', '/a/b.css', unfollowed],
    ['a home address', '~/b.css', unfollowed],
    ['an import of the package', '#b.css', unfollowed],
    ['npm:', 'npm:p/b.css', outside],
    ['a pipeline', 'data-url:./b.css', unfollowed],
    ['a scheme', 'mailto:b.css', outside],
    ['out of the repository', '../../b.css', outside],
    ['a space around the address', ' ./b.css', unfollowed],
    ['a space around a bare name', 'b.css ', unfollowed],
    ['a bare name of a sheet', 'none.css', unfollowed],
    ['a bare name', 'tailwindcss', outside],
    ['a bare path of a package', 'p/dist/none.css', outside],
  ];
  for (const [name, specifier, expected] of CASES) it(name, () => expect(answer(specifier)).toEqual(expected));

  it('does not follow a bare name under postcss-import with paths', () => {
    expect(answer('p', { project: { ...project, settingsFor: () => ({ alias: () => undefined, postcssPaths: true }) } })).toEqual(unfollowed);
  });
  it('is not read where another sheet may read the address', () => {
    expect(answer('./b.css', { project: { ...project, readFromOwnFolder: () => false } })).toEqual(unfollowed);
  });
});

describe('a long sheet', () => {
  const TEXTS = {
    'many @import': (n) => '@import "a.css" screen;\n'.repeat(n),
    'many dropped parts': (n) => '// n\n.a{b:url(x)}\n.c{ // d\ne:f}\n'.repeat(n),
    'one long string': (n) => `@import "${'a'.repeat(n * 20)}";`,
    'deep blocks': (n) => '.a{'.repeat(n),
  };
  for (const [name, make] of Object.entries(TEXTS)) {
    it(`is read in linear time: ${name}`, async () => {
      const run = (n) => read(make(n), (file) => cheapest(() => cpu(() => cssExtractor.uses(file).length + Number(cssDropped(file)(file.tree.rootNode)))));
      await assertLinear(() => run(8000 * SMALL), () => run(8000));
    });
    it(`takes no more tree steps than the sheet has characters: ${name}`, async () => {
      const code = make(8000);
      await read(code, (file) => withinTreeSteps(file.tree.rootNode, code.length, () => cssExtractor.uses(file).length + Number(cssDropped(file)(file.tree.rootNode))));
    });
  }
});

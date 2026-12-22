import { describe, it, expect } from '../../helpers/expect.mjs';
import { withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { assertLinear, cheapest, cpu, SMALL, withinTreeSteps } from '../../helpers/work.mjs';
import { listedFileView, makeResolvePathToFile } from '@chrisdudek/runes/relations';
import { cssFromUses } from '../../../dist/relations/extractors/css-from.mjs';

const read = (code, fn, language = 'css') => withParsedFile(`a/x.${language}`, code, (tree) => fn(parsedFile(`a/x.${language}`, code, tree, language)));
/** Each use as `line form specifier`. */
const uses = (code, language) => read(code, (file) => cssFromUses(file).map((dep) => `${dep.line} ${dep.candidates[0].callForm.replace('style-', '')} ${dep.candidates[0].specifier}`), language);

const table = (cases, language) => {
  for (const [name, code, expected] of cases) it(name, async () => expect(await uses(code, language)).toEqual(expected));
};

describe('composes', () => {
  table([
    ['several names, several sources, global among them', '.a{composes: p q from "./a.css", r from global, s, t from "./b.css"}', ['1 from ./a.css', '1 from ./b.css']],
    ['several rules', '.a{composes: p from "./a.css"}\n.b{composes: q from "./b.css"}', ['1 from ./a.css', '2 from ./b.css']],
    ['the line of the address', '.a{composes: p\n  from\n  "./a.css"}', ['3 from ./a.css']],
    ['the property in capitals', '.a{COMPOSES: p from "./a.css"}', ['1 from ./a.css']],
    ['a from in a comment', '.a{composes: p /* from "./a.css" */}', []],
    ['a from in a string', '.a{composes: "from ./a.css"; content: "composes: x from \'b.css\'"}', []],
    ['no names', '.a{composes: from "./a.css"}', []],
    ['something after the source', '.a{composes: p from "./a.css" q}', []],
    ['!important, which a tool takes off the value', '.a{composes: p from "./a.css" !important}', ['1 from ./a.css']],
    ['another property', '.a{compose: p from "./a.css"}', []],
    ['an empty address', '.a{composes: p from ""}', []],
    ['a // in the block', '.a{\n// n\ncomposes: p from "./a.css";\ncomposes: q from "./b.css"}', ['4 from ./b.css']],
    ['the block after an error of the sheet', '}\n.a{composes: p from "./a.css"}\n.b{composes: q from "./b.css"}', ['3 from ./b.css']],
    ['an escape', '.a{composes: p from "./\\61 .css"}', ['1 from ./a.css']],
  ]);
});

describe('@value', () => {
  table([
    ['a list in parentheses', '@value (\n a,\n b as c\n) from "./v.css";', ['4 from ./v.css']],
    ['a name for composes, on the line of from', '@value v: "./v.css";\n.a{composes: p from v}', ['2 from ./v.css']],
    ['a definition with no colon', '@value v "./v.css";\n@value a from v;', ['2 from ./v.css']],
    ['a from before the definition', '@value a from v;\n@value v: "./v.css";', []],
    ['the latest definition', '@value v: "./v.css";\n@value v: "./w.css";\n@value a from v;', ['3 from ./w.css']],
    ['a name given no string any more', '@value v: "./v.css";\n@value v: red;\n@value a from v;', []],
    ['a name taken from another file', '@value v: "./v.css";\n@value v from "./p.css";\n@value a from v;', ['2 from ./p.css']],
    ['a name that names another name', '@value v: "./v.css";\n@value w: v;\n@value a from w;', []],
    ['a name nobody gives', '@value a from v;', []],
    ['from global', '@value global: "./v.css";\n@value a from global;', []],
    ['a from in a string', '@value t: "x from \'./v.css\'";', []],
    ['a from in a comment', '@value a /* from "./v.css" */;', []],
    ['a definition a // drops', '// n\n@value v: "./v.css";\n.a{}\n@value a from v;', []],
    ['the keyword in capitals', '@VALUE a from "./v.css";', []],
  ]);
});

describe(':import and var()', () => {
  table([
    [':import inside a block', '@media print { :import("./a.css") { x: y } }', []],
    [':import after another selector', 'a:import("./a.css") { x: y }', []],
    [':export alone', ':export { x: y }', []],
    ['var() with a fallback and one inside it', '.a{b: var(--c from "./a.css", var(--d from "./b.css"))}', ['1 from ./a.css', '1 from ./b.css']],
    ['var() in a custom property', '.a{--y: var(--c from "./a.css")}', ['1 from ./a.css']],
    ['var() in a condition', '@supports (a: var(--c from "./a.css")) { .a{b:c} }', []],
    ['var() without from', '.a{b: var(--c, "from")}', []],
    ['var() from a name of @value', '@value v: "./v.css";\n.a{b: var(--c from v)}', []],
  ]);
});

describe('Tailwind', () => {
  table([
    ['@reference, with what follows an address', '@reference "./a.css" source(none);', ['1 import ./a.css']],
    ['@reference of a url()', '@reference url(./a.css);', []],
    ['@reference with no ;', '@reference "./a.css"\n@config "./t.js";', []],
    ['@config and @plugin with options', '@config "./t.js";\n@plugin "./p" { a: b; }', ['1 tool ./t.js', '2 tool ./p']],
    ['@config and @plugin inside a block', '.a{ @config "./t.js"; @plugin "./p"; }', []],
    ['@config with a block', '@config "./t.js" { a: b }', []],
    ['patterns of @source', '@source "../**/*.js";\n@source not "./x";\n@source inline("{a,}b");\n@tailwind utilities;', []],
    ['the keyword in capitals', '@CONFIG "./t.js";', []],
  ]);
});

describe('in a .scss file', () => {
  table(
    [
      ['a variable in the address', '.a{composes: p from $v}', ['1 computed $v']],
      ['an interpolation', '@reference "#{$v}.css";\n@config "#{$v}";', ['1 computed #{$v}.css', '2 computed #{$v}']],
      ['a calculation', '.a{composes: p from $d + "/a.css"}', ['1 computed $d + "/a.css"']],
      ['a comment of Sass', '.a{\n// composes: p from "./a.css"\ncomposes: q from "./b.css"}', ['3 from ./b.css']],
      ['the other forms', '@value a from "./v.css";\n:import("./i.css"){x:y}\n@plugin "p";', ['1 from ./v.css', '2 from ./i.css', '3 tool p']],
    ],
    'scss',
  );
});

describe('the script @config and @plugin name', () => {
  const FILES = {
    'package.json': '{ "name": "root", "workspaces": ["packages/*"] }',
    'packages/p/package.json': '{ "name": "p", "exports": { ".": "./main.js" } }',
    'packages/p/main.js': '',
    'a/t.js': '',
    'a/u.json': '',
    'a/u.ts': '',
    'a/d/index.js': '',
    'a.js': '',
  };
  const resolve = makeResolvePathToFile('/absent', undefined, undefined, { files: listedFileView(Object.keys(FILES), (file) => FILES[file]) });
  const CASES = [
    ['the file as named', './t.js', 'a/t.js'],
    ['an ending added', './t', 'a/t.js'],
    ['.json before .ts', './u', 'a/u.json'],
    ['a folder', './d', undefined],
    ['the folder of the sheet', '.', undefined],
    ['out of the repository', '../../t.js', undefined],
    ['a package of the repository', 'p', 'packages/p/main.js'],
    ['a path its exports do not list', 'p/main.js', undefined],
    ['another package', '@tailwindcss/typography', undefined],
  ];
  for (const [name, specifier, expected] of CASES) it(name, () => expect(resolve(specifier, 'a/x.css', 'css', false, undefined, 'style-tool')).toEqual(expected));

  it('is not read from a Sass partial', () => expect(resolve('./t.js', 'a/_x.scss', 'scss', false, undefined, 'style-tool')).toBeUndefined());
});

describe('a long sheet', () => {
  const TEXTS = {
    'many composes': (n) => '.a{composes: p q from "./a.css", r from "./b.css"}\n'.repeat(n),
    'many names': (n) => '@value v: "./a.css";\n@value a from v;\n:import("./b.css"){x:y}\n'.repeat(n),
    'many parts in one value': (n) => `.a{composes: ${'p from "./a.css", '.repeat(n)}p}`,
    'many var()': (n) => `.a{b: ${'var(--c from "./a.css") '.repeat(n)}}`,
  };
  for (const [name, make] of Object.entries(TEXTS)) {
    it(`is read in linear time: ${name}`, async () => {
      const run = (n) => read(make(n), (file) => cheapest(() => cpu(() => cssFromUses(file).length)));
      await assertLinear(() => run(4000 * SMALL), () => run(4000));
    });
    it(`takes no more tree steps than the sheet has characters: ${name}`, async () => {
      const code = make(4000);
      await read(code, (file) => withinTreeSteps(file.tree.rootNode, code.length, () => cssFromUses(file).length));
    });
  }
});

import { describe, it, expect } from '../../helpers/expect.mjs';
import { withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { assertLinear, counted, SMALL } from '../../helpers/work.mjs';
import { lessFromUses } from '../../../dist/relations/extractors/less-from.mjs';

const read = (code, fn) => withParsedFile('a/x.less', code, (tree) => fn(parsedFile('a/x.less', code, tree, 'less')));
/** Each use as `line form specifier`. */
const uses = (code) => read(code, (file) => lessFromUses(file).map((dep) => `${dep.line} ${dep.candidates[0].callForm} ${dep.candidates[0].specifier}`));
const table = (cases) => {
  for (const [name, code, expected] of cases) it(name, async () => expect(await uses(code)).toEqual(expected));
};

describe('composes in a Less file', () => {
  table([
    ['several names and sources, global among them', '.a { composes: p q from "./a.css", r from global, s from "./b.css" }', ['1 style-from ./a.css', '1 style-from ./b.css']],
    ['a from on its own line, a merge, !important', '.a { composes+_: p\n from\n "./a.css" !important }', ['3 style-from ./a.css']],
    ['a from that touches its address, which Less writes apart', '.a { composes: p from"./a.css" }', ['1 style-from ./a.css']],
    ['a name called from', '.a { composes: from from "./a.css" }', ['1 style-from ./a.css']],
    ['in a mixin nobody calls', '.m() { composes: p from "./a.css" }', ['1 style-from ./a.css']],
    ['from a variable, computed', '.a { composes: p from @f, q from $g, r from "@{d}/a.css" }', ['1 computed @f', '1 computed $g', '1 computed @{d}/a.css']],
    ['not behind ~, which Less writes without quotes', '.a { composes: p from ~"./a.css" }', []],
    ['not with something after, another property or no names', '.a { composes: p from "a" q; compose: p from "b"; composes: from "c" }', []],
    ['not in a comment or a string', '.a { composes: p /* from "a" */; c: "composes: x from \'b\'" }\n// composes: p from "c"', []],
    ['not an empty address', '.a { composes: p from "" }', []],
  ]);
});

describe('@value in a Less file', () => {
  table([
    ['a name, a list, parentheses', '@value a from "./a.css";\n@value a, b as c from "./b.css";\n@value (\n a,\n b\n) from "./c.css";', ['1 style-from ./a.css', '2 style-from ./b.css', '6 style-from ./c.css']],
    ['a list over several lines without parentheses, which Less writes on one', '@value a,\n b from "./a.css";', ['2 style-from ./a.css']],
    ['comments', '@value a /* ; */ from // c\n "./a.css";', ['2 style-from ./a.css']],
    ['in a rule and in @media', '.x { @value a from "./a.css"; }\n@media print { @value b from "./b.css"; }', ['1 style-from ./a.css', '2 style-from ./b.css']],
    ['from a variable, computed', '@value a from @f;\n@value b from "@{d}/a.css";', ['1 computed @f', '2 computed @{d}/a.css']],
    ['not a definition, a variable named value, or a name given through one', '@value v: "./v.css";\n@value a from v;\n@value: "x";', []],
    ['not without its ;, with more behind the address, behind ~ or with a block', '@value a from "a"\n;@value b from "b" q;\n@value c from ~"c";\n@value d from "d" {}\n@value e from "e" !important;', ['1 style-from a']],
    ['not where Less refuses it', '@value a from "a.css"', []],
    ['the lines of many in one file', '@value a from "./a.css";\n\n@value b from "./b.css";', ['1 style-from ./a.css', '3 style-from ./b.css']],
  ]);
});

describe(':import and var() in a Less file', () => {
  table([
    [':import at the top', ':import("./a.css") { i: z }', ['1 style-from ./a.css']],
    [':import in a rule, with a space or a variable', '.a { :import("./b.css") {} }\n:import( "c.css") {}\n:import(@c) {}\n:import("@{d}/e.css") {}', ['3 computed @c', '4 computed @{d}/e.css']],
    ['var() from a sheet', '.a { c: calc(var(--x from "./a.css")); d: var(--y FROM @f) }', ['1 style-from ./a.css', '1 computed @f']],
    ['not var() in a condition, without -- or behind ~', '@supports (c: var(--x from "a")) {}\n.a { c: var(x from "b"); d: var(--y from ~"c") }', []],
    ['not a var() fallback', '.a { c: var(--x, "a") }', []],
  ]);
});

describe('@reference and @config in a Less file', () => {
  table([
    ['a sheet and a script', '@reference "./a.css";\n@config "./b.js";', ['1 style-import ./a.css', '2 style-tool ./b.js']],
    ['@reference in a rule too, @config only at the top', '.x { @reference "a.css"; @config "b.js"; }', ['1 style-import a.css']],
    ['a condition after @reference', '@reference "a.css" theme(reference);', ['1 style-import a.css']],
    ['not @config with more, not url(), ~ or a missing ;', '@config "a.js" q;\n@config url(b.js);\n@reference ~"c.css";\n@reference "d.css" "e.css";\n@reference "f.css"', []],
    ['a variable in the address', '@reference "@{d}/a.css";', ['1 computed @{d}/a.css']],
  ]);
});

describe('a name of @value in an address', () => {
  table([
    ['gives no use in composes and :import, wherever the name is given', ':import("./a.css") {}\n.x { composes: p from "./b.css", q from "./c.css" }\n@value a: red;\n@value b from "./v.css";', ['2 style-from ./c.css', '4 style-from ./v.css']],
    ['counts in var(), @value from, @reference and @config, as in CSS', '@value a: red;\n@value x from "./a.css";\n.x { c: var(--y from "./a.css") }\n@reference "./a.css";\n@config "./a.js";', ['2 style-from ./a.css', '3 style-from ./a.css', '4 style-import ./a.css', '5 style-tool ./a.js']],
  ]);
});

describe('a long sheet', () => {
  const sizes = [
    ['of @value without ;', (n) => '@value a from "b"\n'.repeat(n)],
    ['of @value with a variable', (n) => '@value a from @b;\n'.repeat(n)],
    ['of one long list', (n) => `@value ${'a, '.repeat(n)}b from "c";`],
    ['of composes', (n) => `.a {\n${'composes: p from "a";\n'.repeat(n)}}`],
    ['of nested blocks', (n) => `${'.a { composes: p from "a"; '.repeat(n)}${'}'.repeat(n)}`],
  ];
  for (const [name, make] of sizes) {
    it(`is read once: ${name}`, async () => {
      const run = (n) => read(make(n), (file) => counted(() => lessFromUses(file).length));
      await assertLinear(() => run(1000 * SMALL), () => run(1000));
    });
  }
});

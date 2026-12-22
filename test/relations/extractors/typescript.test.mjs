// Moved from Yggdrasil source/cli/tests/unit/relations/extractors/typescript.test.ts (vitest) to node:test; the assertions are unchanged.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { runExtractor, withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { assertLinear, cpu, SMALL, withinTreeSteps } from '../../helpers/work.mjs';
import { sfcScriptView } from '@chrisdudek/runes/relations';
import { typescriptExtractor } from '../../helpers/internal/relations.mjs';

const run = (code, ext = '.ts', lang = 'typescript') =>
  runExtractor(typescriptExtractor, lang, ext, code);
const importsOf = async (view) =>
  (await run(view.content, '.js', 'javascript')).uses.map((u) => [u.candidates[0].specifier, u.line]);

describe('typescript extractor — the files an Angular component names', () => {
  const named = async (code, ext, lang) => (await run(code, ext, lang)).uses
    .filter((u) => u.candidates[0].callForm === 'new-url')
    .map((u) => [u.candidates[0].specifier, u.line]);
  const component = (object) => `@Component(${object})\nclass X {}`;

  it('reads templateUrl, styleUrl and each plain string of styleUrls, each on its own line, with `./` added', async () => {
    const code = component(`{
  selector: 'app-x',
  templateUrl: 'x.html',
  'styleUrl': \`../y.css\`,
  styleUrls: [
    './a.css',
    base + 'b.css',
    \`\${dir}/c.css\`,
    'd\\u002e.css',
    ...more,
    '/e.css',
  ],
}`);
    expect(await named(code)).toEqual([['./x.html', 3], ['../y.css', 4], ['./a.css', 6], ['./d..css', 9], ['/e.css', 11]]);
    expect(await named(code, '.js', 'javascript')).toEqual(await named(code));
  });

  it('reads the call named Component, wherever it is imported from, and no other', async () => {
    expect(await named(`import { Component } from '@stencil/core';\n` + component(`{ styleUrl: 'x.css' }`))).toEqual([['./x.css', 2]]);
    expect(await named(`import { Component as C } from '@angular/core';\n@C({ templateUrl: 'x.html' })\nclass X {}`)).toEqual([]);
    expect(await named(`@core.Component({ templateUrl: 'x.html' })\nclass X {}`)).toEqual([]);
    expect(await named(`@Directive({ templateUrl: 'x.html' })\nclass X {}`)).toEqual([]);
    expect(await named(`Component({ templateUrl: 'x.html' });\nconst o = { templateUrl: 'y.html' };`)).toEqual([]);
  });

  it('reads the decorator of a class, however the class is written, and not one of a member or a parameter', async () => {
    const decorator = `@Component({ templateUrl: 'x.html' })`;
    for (const code of [
      `${decorator} export class X {}`, `export ${decorator} class X {}`, `${decorator} export default class extends B {}`, `${decorator} export abstract class X {}`,
      `${decorator} abstract class X {}`, `const X = ${decorator} class {};`, `@Other() ${decorator} class X {}`,
      `${decorator} export class X {`, `${decorator} export class X { a( { }`,
    ]) expect(await named(code)).toEqual([['./x.html', 1]]);
    for (const code of [`class A { ${decorator} m() {} }`, `class A { ${decorator} p = 1; }`, `class A { ${decorator} get p() { return 1; } }`]) {
      expect(await named(code)).toEqual([]);
      expect(await named(code, '.js', 'javascript')).toEqual([]);
    }
    expect(await named(`class A { constructor(${decorator} p) {} }`)).toEqual([]);
  });

  it('says nothing of a value it cannot read, of a key elsewhere than in the first argument, or of an address that is no path', async () => {
    for (const object of [
      `{ templateUrl: url }`, `{ templateUrl: 'a' + '.html' }`, `{ styleUrls: 'x.css' }`, `{ styleUrls: { ios: url, md: ['x.md.css'] } }`, `{ styleUrl: ['x.css'] }`,
      `{ host: { templateUrl: 'x.html' } }`, `{ ['templateUrl']: 'x.html' }`, `{}, { templateUrl: 'x.html' }`, `options`,
      `{ templateUrl: '' }`, `{ templateUrl: 'https://x.dev/a.html' }`, `{ templateUrl: '//x.dev/a.html' }`, `{ templateUrl: '#a' }`, `{ template: '<p></p>', styles: ['p {}'] }`,
    ]) expect(await named(component(object))).toEqual([]);
  });

  it('reads thousands of components in one file in work that grows with the file', async () => {
    const read = async (size) => {
      const code = Array.from({ length: Math.round(size * 9000) }, (_, i) => `@Component({ selector: 'x-${i}', templateUrl: './t${i}.html', styleUrls: ['s${i}.css'] })\nexport class X${i} {}\n`).join('');
      return withParsedFile('c/x.ts', code, (tree) => cpu(() => typescriptExtractor.uses(parsedFile('c/x.ts', code, tree, 'typescript'))));
    };
    await assertLinear(() => read(SMALL), () => read(1));
  });

  it('reads a long list of stylesheets in work that grows with its length', async () => {
    const list = (n) => component(`{ styleUrls: [${Array.from({ length: n }, (_, i) => `'s${i}.css'`).join(', ')}] }`);
    const read = async (size) => {
      const code = list(size * 20000);
      return withParsedFile('c/x.ts', code, (tree) => cpu(() => typescriptExtractor.uses(parsedFile('c/x.ts', code, tree, 'typescript'))));
    };
    await assertLinear(() => read(SMALL), () => read(1));
  });
});

describe('typescript extractor — uses()', () => {
  it('detects relative ESM imports as path hints', async () => {
    const { uses } = await run(`import { svc } from './svc';\nimport * as u from '../util/u';`);
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './svc' }], kind: 'import' }),
    );
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: '../util/u' }] }),
    );
  });
  it('hands scheme specifiers (node builtins, URLs) and bare ones to the resolver', async () => {
    const { uses } = await run(`import path from 'node:path';\nimport { z } from 'zod';\nimport u from 'https://x.dev/u.js';`);
    expect(uses.map((u) => u.candidates[0].specifier)).toEqual(['node:path', 'zod', 'https://x.dev/u.js']);
  });
  it('gives whole-statement import type its edge (a type-only import is a dependency)', async () => {
    const { uses } = await run(`import type { T } from './t';\nimport { a } from './ab';`);
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './t' }], line: 1 }),
    );
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './ab' }] }),
    );
  });
  it('detects re-exports with a source (not local exports)', async () => {
    const { uses } = await run(
      `export { re } from './reexp';\nexport * from './star';\nexport const local = 1;`,
    );
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './reexp' }] }),
    );
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './star' }] }),
    );
    expect(uses).toHaveLength(2);
  });
  it('detects require() and import-equals-require', async () => {
    const { uses } = await run(`const a = require('./a');\nimport b = require('./b');`);
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './a', callForm: 'require' }] }),
    );
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './b', callForm: 'require' }] }),
    );
  });
  it('detects literal dynamic import, skips non-literal', async () => {
    const { uses } = await run(
      "const d = import('./d');\nconst e = import(`./x-${v}`);\nconst f = import(v);",
    );
    expect(uses.filter((u) => u.candidates[0].kind === 'path')).toHaveLength(1);
    expect(uses[0].candidates[0]).toEqual({ kind: 'path', specifier: './d', callForm: 'import' });
  });
  it('detects a no-substitution template-literal dynamic import() and require(), still skips interpolated', async () => {
    // A backtick specifier with no `${…}` is static and statically resolvable — TS/esbuild/Node
    // treat it identically to a quoted string — so it must yield an edge. An INTERPOLATED
    // template literal stays non-static and skipped.
    const { uses } = await run(
      'const a = import(`./a`);\nconst b = require(`./b`);\nconst c = import(`./x-${v}`);',
    );
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './a', callForm: 'import' }] }),
    );
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './b', callForm: 'require' }] }),
    );
    expect(uses.filter((u) => u.candidates[0].kind === 'path')).toHaveLength(2);
  });
  it('carries no call form on an import or export statement, and one per call when both forms name a specifier on a line', async () => {
    const { uses } = await run(`import a from './a';\nexport * from './b';\nconst c = [require('./c'), import('./c')];`);
    expect(uses.map((u) => [u.candidates[0], u.line])).toEqual([
      [{ kind: 'path', specifier: './a' }, 1],
      [{ kind: 'path', specifier: './b' }, 2],
      [{ kind: 'path', specifier: './c', callForm: 'require' }, 3],
      [{ kind: 'path', specifier: './c', callForm: 'import' }, 3],
    ]);
  });
  it('marks no call form on an import type, which is read by the format of its file like an import statement', async () => {
    const typed = [
      "type M = typeof import('./m');",
      "let v: import('./t').T;",
      "type A = import('./a').T | null;",
      "type B = Array<import('./b').T>;",
      "const w = {} as import('./w').T;",
      "const s = x satisfies import('./s').T;",
      "const f = vi.fn<() => typeof import('./f')>();",
      "function g<T extends import('./g1').T = import('./g2').T>() {}",
      "let a = <import('./cast').T>x;",
      "function p(x: unknown): x is import('./p').T { return true; }",
      "function q(x: unknown): asserts x is import('./q').T {}",
      "class C extends B<import('./c').T> {}",
      "const D = class extends B<import('./d').T> {};",
      "export default class extends B<import('./e').T> {}",
      "class F implements I<import('./i').T> {}",
      "h<import('./h1').T>();",
      "h<import('./h2').T>`x`;",
      "new H<import('./h3').T>();",
      "type K = keyof import('./k').T;",
      "type P = (import('./par').T);",
      "type Q = (import('./parr').T)[];",
      "type L = `x${import('./l').T}`;",
      "type R = readonly import('./r').T[];",
      "type S = import('./cond').T extends infer U ? U : never;",
    ];
    // One statement a file: the grammar's recovery from a type it cannot read can run on into the next statement.
    for (const line of typed) {
      const { uses } = await run(line);
      const forms = uses.map((u) => u.candidates[0].callForm);
      expect(forms.length, line).toBe(line.split('import(').length - 1);
      expect(forms.filter((f) => f !== undefined), line).toEqual([]);
    }
    const { uses } = await run(["const d = import('./value');", "const e = (await import('./value2')) as import('./e2').T;", "import type R2 = require('./r2');"].join('\n'));
    const form = new Map(uses.map((u) => [u.candidates[0].specifier, u.candidates[0].callForm]));
    expect(form.get('./value')).toBe('import');
    expect(form.get('./value2')).toBe('import');
    expect(form.get('./e2')).toBeUndefined();
    expect(form.get('./r2')).toBe('require');
  });
  it('keeps the import call form on an import() in the heritage clause of a class or interface, which holds expressions', async () => {
    const { uses } = await run("class C implements import('./a').B {}\ninterface I extends import('./b').B {}\nconst x = foo(import('./c'), [import('./d')]);");
    const form = new Map(uses.map((u) => [u.candidates[0].specifier, u.candidates[0].callForm]));
    expect(form.get('./a')).toBe('import');
    expect(form.get('./b')).toBe('import');
    expect(form.get('./c')).toBe('import');
    expect(form.get('./d')).toBe('import');
  });
  it('javascript: detects require + import, no crash on no-type-syntax', async () => {
    const { uses } = await run(`import x from './x';\nconst y = require('./y');`, '.js', 'javascript');
    expect(uses).toHaveLength(2);
  });
  it('gives a whole-statement namespace type import its edge (`import type * as T from ...`)', async () => {
    const { uses } = await run(`import type * as T from './t';\nimport { a } from './ab';`);
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './t' }], line: 1 }),
    );
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './ab' }] }),
    );
  });
  it('keeps an inline-type import that still has a runtime binding (`import { type A, b }`)', async () => {
    // The `type` modifier sits inside the specifier, not as a statement-level token,
    // so the statement is NOT a whole-statement type import and must be kept.
    const { uses } = await run(`import { type A, b } from './m';`);
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './m' }] }),
    );
  });

  it('gives a whole-statement export type re-export its edge (`export type { X } from`)', async () => {
    // `export type { X } from './m'` republishes a type of ./m: this module's surface
    // depends on it, so it is a dependency like a value re-export.
    const { uses } = await run(`export type { X } from './typeonly';\nexport { v } from './value';`);
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './typeonly' }], line: 1 }),
    );
    // The value re-export on the next line is unaffected.
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './value' }] }),
    );
  });

  it('gives an all-inline-type named import its edge (`import { type A, type B } from`)', async () => {
    const { uses } = await run(`import { type A, type B } from './alltype';`);
    expect(uses.map((u) => u.candidates[0])).toEqual([{ kind: 'path', specifier: './alltype' }]);
  });

  it('gives an all-inline-type named export its edge (`export { type A, type B } from`)', async () => {
    const { uses } = await run(`export { type A, type B } from './alltype';`);
    expect(uses.map((u) => u.candidates[0])).toEqual([{ kind: 'path', specifier: './alltype' }]);
  });

  it('gives `export type * from` and `export type * as ns from` their edges', async () => {
    const { uses } = await run(`export type * from './a';\nexport type * as ns from './b';`);
    expect(uses.map((u) => [u.candidates[0], u.line])).toEqual([
      [{ kind: 'path', specifier: './a' }, 1],
      [{ kind: 'path', specifier: './b' }, 2],
    ]);
  });

  it('KEEPS a mixed inline-type export re-export (`export { type A, b } from`)', async () => {
    // `b` is a runtime re-export → exactly one edge survives.
    const { uses } = await run(`export { type A, b } from './mixed';`);
    expect(
      uses.filter((u) => u.candidates[0].kind === 'path' && u.candidates[0].specifier === './mixed'),
    ).toHaveLength(1);
  });

  it('KEEPS an all-inline-type import that still has a default binding (`import def, { type A } from`)', async () => {
    // The default `def` is a runtime binding even though every named specifier is type-only.
    const { uses } = await run(`import def, { type A } from './withdefault';`);
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './withdefault' }] }),
    );
  });

  it('KEEPS a namespace export re-export (`export * as ns from`) — never type-only', async () => {
    // `export type * as` is not valid TS; a namespace re-export is always a runtime edge.
    const { uses } = await run(`export * as ns from './ns';`);
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './ns' }] }),
    );
  });

  it('KEEPS an empty re-export clause (`export {} from`) — not provably type-only', async () => {
    // Zero specifiers: not provably a type-only construct, so the edge is conservatively kept.
    const { uses } = await run(`export {} from './empty';`);
    expect(uses).toContainEqual(
      expect.objectContaining({ candidates: [{ kind: 'path', specifier: './empty' }] }),
    );
  });

  it('deduplicates two require() calls for the same module on one line', async () => {
    const { uses } = await run(`const a = require('./a'); const b = require('./a');`);
    expect(
      uses.filter((u) => u.candidates[0].kind === 'path' && u.candidates[0].specifier === './a'),
    ).toHaveLength(1);
  });
  it('ignores ordinary calls and member calls that merely take a string argument', async () => {
    // `foo('./x')` (plain identifier callee, not `require`) and `obj.method('./x')`
    // (member-expression callee) are neither dynamic import nor require → no edge.
    const { uses } = await run(`foo('./x');\nobj.method('./y');`);
    expect(uses).toHaveLength(0);
  });
  it('emits nothing for a dynamic import of the empty string literal', async () => {
    // `import('')` yields an empty specifier (the string node has no string_fragment);
    // the emit guard drops the empty / non-relative specifier.
    const { uses } = await run(`const d = import('');`);
    expect(uses).toHaveLength(0);
  });
  it('emits nothing for a require with no arguments', async () => {
    // `require()` has an empty argument list → firstArgument is null → no edge.
    const { uses } = await run(`const x = require();`);
    expect(uses).toHaveLength(0);
  });
});

describe('typescript extractor — one type-only rule, new forms, grammar recovery', () => {
  it('gives `import type X = require()` and an import() in any type position an edge, like value positions', async () => {
    const { uses } = await run(
      [
        `import type B = require('./b');`,
        `type M = typeof import('./m');`,
        `let v: import('./t').T;`,
        `const w = {} as import('./t2').T;`,
        `const s = x satisfies import('./t3').T;`,
        `const f = vi.fn<() => typeof import('./t4')>();`,
        `function g<T extends import('./t5').T = import('./t6').T>() {}`,
        `const d = import('./value');`,
        `const e = (await import('./value2')) as import('./t7').T;`,
        `import C = require('./c');`,
      ].join('\n'),
    );
    expect(uses.map((u) => [(u.candidates[0]).specifier, u.line]).sort()).toEqual(
      [
        ['./b', 1],
        ['./m', 2],
        ['./t', 3],
        ['./t2', 4],
        ['./t3', 5],
        ['./t4', 6],
        ['./t5', 7],
        ['./t6', 7],
        ['./value', 8],
        ['./value2', 9],
        ['./t7', 9],
        ['./c', 10],
      ].sort(),
    );
  });

  it('a module augmentation names its module: relative always, bare only in a module file, never a wildcard', async () => {
    // Script file (no top-level import/export): a bare `declare module` is an ambient declaration.
    const script = await run(`declare module './m' { interface X { a: 1 } }\ndeclare module 'pkg' {}\ndeclare module '*.css';`);
    expect(script.uses.map((u) => [u.candidates[0], u.line])).toEqual([[{ kind: 'path', specifier: './m' }, 1]]);
    // Module file: a bare name is an augmentation of that module.
    const mod = await run(`declare module './m' { interface X { a: 1 } }\ndeclare module 'pkg' {}\ndeclare module '*.css';\nexport {};`);
    expect(mod.uses.map((u) => [u.candidates[0], u.line])).toEqual([
      [{ kind: 'path', specifier: './m' }, 1],
      [{ kind: 'path', specifier: 'pkg' }, 2],
    ]);
  });

  it('emits `new URL(lit, import.meta.url)` only for a literal import.meta.url base; a bare name is made relative', async () => {
    const { uses } = await run(
      `new URL('./a.wasm', import.meta.url);\nnew URL('b.js', import.meta.url);\nnew URL('./c.js', base);\nnew URL('https://x.dev/', import.meta.url);\nnew URL(\`./d-\${n}.js\`, import.meta.url);`,
    );
    expect(uses.map((u) => u.candidates[0])).toEqual([
      { kind: 'path', specifier: './a.wasm', callForm: 'new-url' },
      { kind: 'path', specifier: './b.js', callForm: 'new-url' },
    ]);
  });

  it('recovers re-exports with attributes, which the shipped grammar turns into ERROR, at their own lines', async () => {
    const { uses } = await run(
      `import { A } from './a';\nexport {\n  B,\n} from './b' with { type: 'json' };\nexport * from './star' with { type: 'json' };\nimport C = require('./c');`,
    );
    expect(uses.map((u) => [u.candidates[0], u.line])).toEqual(
      expect.arrayContaining([
        [{ kind: 'path', specifier: './a' }, 1],
        [{ kind: 'path', specifier: './b' }, 2],
        [{ kind: 'path', specifier: './star' }, 5],
        [{ kind: 'path', specifier: './c', callForm: 'require' }, 6],
      ]),
    );
    expect(uses).toHaveLength(4);
  });

  it('recovery keeps the type-only rule: a recovered `export type` or all-`type` clause gives its edge', async () => {
    const { uses } = await run(
      `export type { B } from './b' with { type: 'json' };\nexport { type C, type D } from './cd' with { type: 'json' };\nexport { type F, g } from './fg' with { type: 'json' };`,
    );
    expect(uses.map((u) => u.candidates[0])).toEqual([
      { kind: 'path', specifier: './b' },
      { kind: 'path', specifier: './cd' },
      { kind: 'path', specifier: './fg' },
    ]);
  });

  it('recovery reads only line-anchored statement text: a commented import inside an ERROR region is not one', async () => {
    // The ERROR region spans all four rows; row 2 is a comment. The clause text of the
    // export itself holds a comment too, so the recovery pattern (which admits only
    // clause characters) does not guess across it: a missed edge, never a wrong one.
    const { uses } = await run(`export {\n  // import { A } from './commented';\n  a,\n} from './real' with { type: 'json' };`);
    expect(uses.some((u) => u.candidates[0].kind === 'path' && u.candidates[0].specifier === './commented')).toBe(false);
  });

  it('a clean parse never runs recovery (no ERROR rows)', async () => {
    // A template literal holding a line-anchored import is not re-read when the tree is clean.
    const { uses } = await run('const s = `\nimport z from \'./tpl\'\n`;');
    expect(uses).toHaveLength(0);
  });
});

describe('sfcScriptView', () => {
  it('blanks everything outside script bodies, keeps line numbers, picks the grammar from lang', () => {
    const vue = sfcScriptView('c/P.vue', '<template>\n  <a/>\n</template>\n<script setup lang="ts">\nimport x from \'./x\';\n</script>\n');
    expect(vue?.language).toBe('typescript');
    expect(vue?.parsePath).toBe('c/P.vue.ts');
    expect(vue?.content.split('\n')[4]).toBe("import x from './x';");
    expect(vue?.content.split('\n')).toHaveLength(7);
    expect(vue?.content).not.toContain('template');
    expect(sfcScriptView('c/B.svelte', '<script>\nimport a from "./a";\n</script>')?.language).toBe('javascript');
    expect(sfcScriptView('c/T.vue', '<script lang="tsx">\n</script><script>\n</script>')?.language).toBe('tsx');
    expect(sfcScriptView('c/N.vue', '<template><a/></template>')).toBeNull();
    expect(sfcScriptView('c/x.ts', '<script></script>')).toBeNull();
  });
  it('reads no script inside an HTML comment, and reads the script beside one', async () => {
    const commented = '<!-- <script>import { d } from "../data/d"</script> -->';
    expect(sfcScriptView('c/V.vue', `<template><b/></template>\n${commented}\n`)).toBeNull();
    expect(sfcScriptView('c/S.svelte', `${commented}\n<p>x</p>`)).toBeNull();
    const beside = sfcScriptView('c/B.vue', `<template><b/></template>\n${commented}\n<script>import { e } from "../data/e"</script>\n`);
    expect(beside.content.split('\n')).toHaveLength(4);
    const { uses } = await run(beside.content, '.js', 'javascript');
    expect(uses.map((u) => [u.candidates[0].specifier, u.line])).toEqual([['../data/e', 3]]);
  });
  it('reads a comment that closes at once, and reads a `<!--` that never closes as text', () => {
    expect(sfcScriptView('c/A.vue', '<!--><script>import a from "./a"</script>').content.trim()).toBe('import a from "./a"');
    expect(sfcScriptView('c/U.vue', '<!-- <script>import a from "./a"</script>').content.trim()).toBe('import a from "./a"');
    expect(sfcScriptView('c/T.vue', '<template><div title="<!--">x</div></template>\n<script>import a from "./a"</script>').content.split('\n')[1].trim()).toBe('import a from "./a"');
    expect(sfcScriptView('c/O.vue', '<script>import a from "./a"')).toBeNull();
  });
  it('keeps the body that an html string names as it was read before comments were skipped', () => {
    const view = sfcScriptView('c/H.svelte', "<p>{@html '<script>'}</p>\n<script>import a from './a'</script>");
    expect(view.content).toBe(`${' '.repeat(19)}'}</p>\n<script>import a from './a'${' '.repeat(9)}`);
  });
  it('gives a use of the file a src names at the line of its script element, in Vue and Svelte', async () => {
    const vue = sfcScriptView('c/s.vue', '<template><b/></template>\n<script src="../data/d.ts"></script>\n');
    expect(vue.content.split('\n')[1].trim()).toBe('import "../data/d.ts";');
    const svelte = sfcScriptView('c/s.svelte', '<p>x</p>\n<script lang="ts" src="../data/d.ts"></script>');
    expect(svelte.language).toBe('typescript');
    for (const view of [vue, svelte]) {
      const { uses } = await run(view.content, view.language === 'typescript' ? '.ts' : '.js', view.language);
      expect(uses.map((u) => [u.candidates[0].specifier, u.line])).toEqual([['../data/d.ts', 2]]);
    }
  });
  it('reads a src in each quoting, one per line, and keeps every line of the view', async () => {
    const view = sfcScriptView('c/m.vue', '<script src="../data/a.ts"></script>\n<script src=\'../data/b.ts\'></script>\n<script src=../data/c.ts></script>');
    expect(view.content.split('\n')).toHaveLength(3);
    const { uses } = await run(view.content, '.js', 'javascript');
    expect(uses.map((u) => [u.candidates[0].specifier, u.line])).toEqual([['../data/a.ts', 1], ['../data/b.ts', 2], ['../data/c.ts', 3]]);
  });
  it('gives no use for a src element with a body, a tag too long for its first line, or a src that names no file', async () => {
    const bodied = sfcScriptView('c/b.vue', '<script src="../data/d.ts">import x from "./x"</script>');
    expect((await run(bodied.content, '.js', 'javascript')).uses.map((u) => [u.candidates[0].specifier, u.line])).toEqual([['./x', 1]]);
    const tall = sfcScriptView('c/t.vue', '<script\n  src="../data/d.ts"></script>');
    expect((await run(tall.content, '.js', 'javascript')).uses).toEqual([]);
    for (const tag of ['<script src="https://cdn.example.com/d.js"></script>', '<script src=""></script>', '<script data-src="../data/d.ts"></script>', '<script :src="file"></script>']) {
      expect((await run(sfcScriptView('c/n.vue', tag).content, '.js', 'javascript')).uses).toEqual([]);
    }
  });
  it('reads a script past a `<!--` in an attribute value, in style, textarea or title text, when a `-->` follows', async () => {
    const cases = [
      '<template><div title="<!--">x</div></template>\n<script>import { d } from "../data/d"</script>\n<p>--></p>\n',
      '<style>p { color: red } <!-- </style>\n<script>import { d } from "../data/d"</script>\n<p>--></p>\n',
      '<textarea><!--</textarea>\n<script>import { d } from "../data/d"</script>\n<p>--></p>\n',
      '<title><!--</title>\n<script>import { d } from "../data/d"</script>\n<p>--></p>\n',
    ];
    for (const file of ['c/a.vue', 'c/a.svelte']) {
      for (const code of cases) {
        expect(await importsOf(sfcScriptView(file, code))).toEqual([['../data/d', 2]]);
      }
    }
  });
  it('reads a script past a `<!--` in a Svelte expression or in a script body, when a `-->` follows', async () => {
    expect(await importsOf(sfcScriptView('c/e.svelte', "<p>{'<!--'}</p>\n<script>import { d } from \"../data/d\"</script>\n<p>--></p>\n"))).toEqual([['../data/d', 2]]);
    expect(await importsOf(sfcScriptView('c/h.svelte', "<p>{@html '<!--'}</p>\n<script>import { d } from \"../data/d\"</script>\n<p>--></p>\n"))).toEqual([['../data/d', 2]]);
    expect(await importsOf(sfcScriptView('c/n.svelte', "<p>{ {a: 1}.a + '<!--' }</p>\n<script>import { d } from \"../data/d\"</script>\n<p>--></p>\n"))).toEqual([['../data/d', 2]]);
    expect(await importsOf(sfcScriptView('c/t.svelte', "<div title={'<!--'}>x</div>\n<script>import { d } from \"../data/d\"</script>\n<p>--></p>\n"))).toEqual([['../data/d', 2]]);
    expect(await importsOf(sfcScriptView('c/b.vue', "<script>const s = '<!--';</script>\n<script>import { d } from \"../data/d\"</script>\n<p>--></p>\n"))).toEqual([['../data/d', 2]]);
    expect(await importsOf(sfcScriptView('c/d.vue', '<template><div title="<!--">x</div></template>\n<script>let i = 2;\nwhile (i-->0) {}\nimport { d } from "../data/d"</script>\n'))).toEqual([['../data/d', 4]]);
  });
  it('reads the script beside a commented-out one in a Svelte component too', async () => {
    const view = sfcScriptView('c/S.svelte', '<p>x</p>\n<!-- <script>import { d } from "../data/d"</script> -->\n<script>import { e } from "../data/e"</script>\n');
    expect(await importsOf(view)).toEqual([['../data/e', 3]]);
  });
  it('reads a src only as a relative path with no quote or backslash, and gives no use for any other', async () => {
    expect(await importsOf(sfcScriptView('c/r.vue', '<script src="../data/d.ts"></script>'))).toEqual([['../data/d.ts', 1]]);
    for (const tag of [
      '<script src="//cdn.example.com/d.js"></script>',
      '<script src="/js/a.js"></script>',
      '<script src="https://cdn.example.com/d.js"></script>',
      `<script src='../data/d" ; import "../data/e.ts'></script>`,
      '<script src="..\\data\\d.ts"></script>',
      '<script src=".\\x.js"></script>',
    ]) {
      expect(await importsOf(sfcScriptView('c/r.vue', tag))).toEqual([]);
    }
  });
});

describe('typescript extractor — test mocks and the bundler forms that stay unread', () => {
  it('gives vi.mock and jest.mock with a literal path the edge of an import() of that path', async () => {
    const { uses } = await run(
      [
        `vi.mock('../data/d');`,
        `jest.mock("./j", () => ({}));`,
        'vi.mock(`../data/t`);',
        `vi.mock(path);`,
        `vi.mock();`,
        `vi.fn('../data/n');`,
        `other.mock('../data/o');`,
      ].join('\n'),
    );
    expect(uses.map((u) => [u.candidates[0].specifier, u.candidates[0].callForm, u.line])).toEqual([
      ['../data/d', 'import', 1],
      ['./j', 'import', 2],
      ['../data/t', 'import', 3],
    ]);
  });
  it('gives the companion forms of a mock with a literal path the same use, and the second path of a chained jest.mock', async () => {
    const { uses } = await run(
      [
        `const real = jest.requireActual('../data/a');`,
        `const fake = jest.requireMock('../data/b');`,
        `const actual = await vi.importActual('../data/c');`,
        `jest.doMock('../data/d', () => ({}));`,
        `vi.doMock('../data/e');`,
        `jest.unmock('../data/f');`,
        `jest.mock('../data/g').mock('../data/h');`,
        `jest.requireActual(name);`,
        `jest.requireActual('../data/i').mock('../data/j');`,
        `vi.mock('../data/k').mock('../data/l');`,
        `other.requireActual('../data/m');`,
        `jest.fn('../data/n');`,
        `jest.dontMock('../data/o'); jest.deepUnmock('../data/p'); jest.setMock('../data/q', {}); jest.createMockFromModule('../data/r');`,
        `vi.unmock('../data/s'); vi.doUnmock('../data/t'); await vi.importMock('../data/u');`,
        `jest.resetModules().mock('../data/v'); jest.doMock('../data/w').unmock('../data/x').setMock('../data/y', {}); a.b.mock('../data/z');`,
        `jest.mock('../data/aa')['mock']('../data/ab'); (0, jest.mock)('../data/ac');`,
        `toString.mock('../data/ad'); constructor.has('../data/ae'); Object.prototype.toString.call(x);`,
        `jest`,
        `  .mock('../data/af')`,
        `  .unmock('../data/ag');`,
        `jest.useFakeTimers().clearAllMocks().doMock('../data/ah'); jest.isolateModules(f).mock('../data/ai'); jest.fn().mock('../data/aj');`,
        `jest.autoMockOff().autoMockOn().onGenerateMock(f).setTimerTickMode('manual').mock('../data/ak'); jest.unstable_mockModule('../data/al', () => ({})); jest.unstable_unmockModule('../data/am');`,
        `jest.unstable_mockModule('../data/an', () => ({})).unstable_unmockModule('../data/ao').mock('../data/ap');`,
      ].join('\n'),
    );
    // A chain is read from its outer call in: the last path of `jest.mock('g').mock('h')` comes first. Every link of a chain gives its use on the line the chain starts, as the call does.
    expect(uses.map((u) => [u.candidates[0].specifier, u.candidates[0].callForm, u.line])).toEqual([
      ['../data/a', 'import', 1],
      ['../data/b', 'import', 2],
      ['../data/c', 'import', 3],
      ['../data/d', 'import', 4],
      ['../data/e', 'import', 5],
      ['../data/f', 'import', 6],
      ['../data/h', 'import', 7],
      ['../data/g', 'import', 7],
      ['../data/i', 'import', 9],
      ['../data/k', 'import', 10],
      ['../data/o', 'import', 13],
      ['../data/p', 'import', 13],
      ['../data/q', 'import', 13],
      ['../data/r', 'import', 13],
      ['../data/s', 'import', 14],
      ['../data/t', 'import', 14],
      ['../data/u', 'import', 14],
      ['../data/v', 'import', 15],
      ['../data/y', 'import', 15],
      ['../data/x', 'import', 15],
      ['../data/w', 'import', 15],
      ['../data/aa', 'import', 16],
      ['../data/ag', 'import', 18],
      ['../data/af', 'import', 18],
      ['../data/ah', 'import', 21],
      ['../data/ai', 'import', 21],
      ['../data/ak', 'import', 22],
      ['../data/al', 'import', 22],
      ['../data/am', 'import', 22],
      ['../data/ap', 'import', 23],
      ['../data/ao', 'import', 23],
      ['../data/an', 'import', 23],
    ]);
  });
  it('reads no use from import.meta.glob or require.context', async () => {
    const { uses } = await run(
      [
        `const m = import.meta.glob('../data/*.ts');`,
        `const c = require.context('../data', false, /\\.ts$/);`,
      ].join('\n'),
    );
    expect(uses).toEqual([]);
  });
});

describe('typescript extractor — declarations()', () => {
  it('returns top-level class/interface/function names', async () => {
    const { declarations } = await run(`export class Foo {}\ninterface Bar {}\nfunction baz(){}`);
    const keys = declarations.map((d) => d.symbolKey);
    expect(keys).toContain('Foo');
    expect(keys).toContain('Bar');
    expect(keys).toContain('baz');
  });
  it('does NOT return a class nested inside a function body', async () => {
    const { declarations } = await run(`function outer(){ class Inner {} }`);
    const keys = declarations.map((d) => d.symbolKey);
    expect(keys).toContain('outer');
    expect(keys).not.toContain('Inner');
  });
  it('does NOT return a class exported inside a namespace block (not program top level)', async () => {
    // The class is wrapped in an export_statement whose parent is the namespace body,
    // not `program` — only the children of `program`, and of an `export_statement` directly under it, are top level.
    const { declarations } = await run(`namespace N { export class Inner {} }`);
    expect(declarations.map((d) => d.symbolKey)).not.toContain('Inner');
  });
});

// Issue 168: on a file the grammar reads as a long flat run of ERROR nodes (a binary video segment named .ts, unterminated strings), the walk asked `node.child(i)` for each child, which counts from the first child on every call, and the declarations asked every candidate for its parent, which tree-sitter answers by searching down from the root; both grew with the square of the file. Held without a clock: the steps the tree's accessors take over about 1 MB stay within a multiple of its length, and its processor time within a multiple of that of an eighth of it.
describe('typescript extractor — about 1 MB of source is read in linear time (issue 168)', () => {
  const MB = 1024 * 1024;
  const timed = async (code) => {
    let out;
    await withParsedFile('big.ts', code, (tree) => {
      const file = parsedFile('big.ts', code, tree, 'typescript');
      const { value, ms } = cpu(() => withinTreeSteps(tree.rootNode, 100 * code.length, () => ({ uses: typescriptExtractor.uses(file), declarations: typescriptExtractor.declarations(file) })));
      out = { ...value.value, ms };
    });
    return out;
  };
  // `make(size)` builds about `size` characters; the result is that of the full read.
  const readsLinearly = async (make) => {
    const [small, built] = [make(MB * SMALL), make(MB)];
    const full = await assertLinear(() => timed(small.code), () => timed(built.code));
    return { ...built, ...full };
  };

  it('a generated API client of about 1 MB', async () => {
    const { uses, declarations, n } = await readsLinearly((size) => {
      let code = "import { http } from './http';\n";
      let n = 0;
      while (code.length < size) {
        code += `export interface Model${n} { id: string; items: Array<Item${n}>; }\nexport async function getModel${n}(id: string): Promise<Model${n}> {\n  return (await import('./models/m${n % 50}')).parse(await http.get(id)) as Model${n};\n}\n`;
        n++;
      }
      return { code, n };
    });
    expect(declarations.length).toBe(2 * n);
    expect(declarations[2 * n - 1]).toEqual({ symbolKey: `getModel${n - 1}`, line: 4 * n - 1 });
    expect(uses.length).toBe(1 + n);
  });

  it('about 1 MB that parses into a flat run of ERROR nodes, with the edges of its swallowed imports still recovered', async () => {
    const { uses, declarations } = await readsLinearly((size) => ({ code: `${'"a(\n'.repeat(size / 4)}import { x } from './kept';\n` }));
    expect(declarations).toEqual([]);
    expect(uses.map((u) => u.candidates[0].specifier)).toEqual(['./kept']);
  });

  it('a chain of Jest module calls of about 1 MB, each link read once', async () => {
    const link = ".mock('./m')";
    const { uses } = await readsLinearly((size) => ({ code: `jest${link.repeat(Math.floor(size / link.length))};\n` }));
    expect(uses.length).toBe(1);
    expect(uses[0].candidates[0].specifier).toBe('./m');
  });
});

describe('sfcScriptView — a component of about 1 MB is read in linear time', () => {
  const MB = 1024 * 1024;
  // The reader works on the text alone, so nothing of it can be counted: the processor time of about 1 MB is held to a multiple of that of an eighth of it. The result is that of the full read.
  const readsLinearly = async (file, make) => {
    const timed = (code) => () => cpu(() => sfcScriptView(file, code));
    return (await assertLinear(timed(make(MB * SMALL)), timed(make(MB)))).value;
  };

  it('a comment that never closes, repeated, leaves the script after them read', async () => {
    const unclosed = `<!--${'x'.repeat(10)}`;
    const view = await readsLinearly('c/big.vue', (size) => `<template>${unclosed.repeat(Math.floor(size / unclosed.length))}</template>\n<script>import a from "./a"</script>\n`);
    expect(view.content).toContain('import a from "./a"');
  });

  it('a run of script tags with no closing angle bracket is read in linear time', async () => {
    expect(await readsLinearly('c/tags.vue', (size) => '<script'.repeat(Math.floor(size / 7)))).toBeNull();
  });

  it('a run of script openings with attributes and no closing angle bracket is read in linear time', async () => {
    // Each opening tries the tag to the end of the component; once one finds no `>`, none after it can.
    for (const [file, opening] of [['c/spaced.vue', '<script '], ['c/quoted.svelte', '<script a="'], ['c/quoted.vue', '<script a="'], ['c/spaced.svelte', '<script ']]) {
      expect(await readsLinearly(file, (size) => opening.repeat(Math.floor(size / opening.length)))).toBeNull();
    }
    // A `>` after the run closes the first opening, whose body never ends: nothing is read, at once.
    expect(await readsLinearly('c/closed.vue', (size) => `${'<script a="'.repeat(Math.floor(size / 11))}>\nimport a from "./a"`)).toBeNull();
  });
});

describe('typescript extractor — the lines of a file whose lines end with a lone CR', () => {
  const LINES = [
    `const a = 1;`,
    `// a comment`,
    `import { b } from './b';`,
    `const c = require('./c');`,
    `const d = import('./d');`,
    `export class K {}`,
  ];
  const linesOf = async (code, ext = '.ts', lang = 'typescript') => {
    const { uses, declarations } = await run(code, ext, lang);
    return { uses: uses.map((u) => [u.candidates[0].specifier, u.line]), declarations: declarations.map((d) => [d.symbolKey, d.line]) };
  };
  const real = { uses: [['./b', 3], ['./c', 4], ['./d', 5]], declarations: [['K', 6]] };

  it('gives every use and declaration the line an editor shows, where a lone CR ends each line or some of them', async () => {
    expect(await linesOf(LINES.join('\r'))).toEqual(real);
    expect(await linesOf(`\uFEFF${LINES.join('\r')}`)).toEqual(real);
    expect(await linesOf(`${LINES.slice(0, 2).join('\r')}\r\n${LINES.slice(2, 4).join('\n')}\n${LINES.slice(4).join('\r')}`)).toEqual(real);
  });

  it('gives a file with LF, CRLF or a BOM the lines it always had, and reads U+2028 as no line end', async () => {
    expect(await linesOf(LINES.join('\n'))).toEqual(real);
    expect(await linesOf(LINES.join('\r\n'))).toEqual(real);
    expect(await linesOf(`\uFEFF${LINES.join('\n')}`)).toEqual(real);
    const separated = await linesOf(['const a = 1;', "const s = 'a\u2028b';", `import { b } from './b';`].join('\n'));
    expect(separated.uses).toEqual([['./b', 3]]);
  });

  it('counts the lines of a code unit outside the basic plane once, before a lone CR as before an LF', async () => {
    const code = [`const s = '\u{1F600}\u{1F600}'; const t = '\u00e9';`, `import { b } from './b';`].join('\r');
    expect((await linesOf(code)).uses).toEqual([['./b', 2]]);
  });

  it('gives an import that the recovery re-reads from an ERROR region its own line', async () => {
    const { uses } = await linesOf([`import { A } from './a';`, `export {`, `  B,`, `} from './b' with { type: 'json' };`, `export * from './star' with { type: 'json' };`].join('\r'));
    expect(uses).toEqual(expect.arrayContaining([['./a', 1], ['./b', 2], ['./star', 5]]));
    expect(uses).toHaveLength(3);
  });

  it('keeps the lone CR line ends of a component in its script view, so a use there has its line too', async () => {
    const vue = sfcScriptView('c/P.vue', ['<template>', '  <a/>', '</template>', '<script setup lang="ts">', "import x from './x';", '</script>', ''].join('\r'));
    expect(vue.content.split('\r')).toHaveLength(7);
    expect((await linesOf(vue.content, '.ts', vue.language)).uses).toEqual([['./x', 5]]);
    const src = sfcScriptView('c/s.vue', ['<template><b/></template>', '<script src="../data/d.ts"></script>', ''].join('\r'));
    expect((await linesOf(src.content, '.js', 'javascript')).uses).toEqual([['../data/d.ts', 2]]);
  });

  it('writes no src import over a lone CR that ends the line of its tag', async () => {
    const view = sfcScriptView('c/t.vue', ['<b/>', '<script', 'src="../data/d.ts"></script>', '<i/>'].join('\r'));
    expect(view.content.split('\r')).toHaveLength(4);
    expect((await linesOf(view.content, '.js', 'javascript')).uses).toEqual([]);
  });
});

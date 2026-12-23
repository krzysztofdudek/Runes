// The lookup of section 5.3 of the note on SCSS, row by row, as Dart Sass 1.109.0 does it, and what the resolver answers where nothing is found. A `.sass` file is a target like any other.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { listedFileView } from '@chrisdudek/runes/relations';
import { resolveScssLoad } from '../../../dist/relations/extractors/scss-resolve.mjs';
import { makeTsResolveDeps } from '../../../dist/relations/extractors/typescript-resolve.mjs';
import { makeStyleProject } from '../../../dist/relations/extractors/style-project.mjs';

const ask = (files, specifier, { from = 'd/m.scss', callForm = 'sass-use', manifests = {} } = {}) => {
  const view = listedFileView([...files, ...Object.keys(manifests)], (p) => manifests[p]);
  const packages = makeTsResolveDeps(view);
  return resolveScssLoad({ specifier, fromFile: from, language: 'scss', callForm }, { files: view, packages, project: makeStyleProject(view, packages) });
};
const file = (f) => ({ file: f });
const split = (...files) => ({ miss: { split: files } });
const unfollowed = { miss: 'unfollowed' };
const outside = { miss: 'outside' };
const imports = { callForm: 'sass-import' };

/** [what is asked, the files of `d/`, the answer] */
const rows = (title, table, options) => describe(title, () => {
  for (const [specifier, files, answer] of table) {
    it(`"${specifier}" over ${files.join(', ') || 'nothing'}`, () => {
      expect(ask(files.map((f) => `d/${f}`), specifier, options)).toEqual(answer);
    });
  }
});

rows('one place', [
  ['a', ['a.scss', 'a.css'], file('d/a.scss')],
  ['a', ['_a.scss', 'a.css'], file('d/_a.scss')],
  ['a', ['a.scss', 'a.sass'], split('d/a.sass', 'd/a.scss')],
  ['a', ['_a.scss', 'a.scss'], split('d/_a.scss', 'd/a.scss')],
  ['a', ['_a.scss', 'a.sass'], split('d/_a.scss', 'd/a.sass')],
  ['a', ['a.sass'], file('d/a.sass')],
  ['a', ['_a.sass'], file('d/_a.sass')],
  ['a', ['_a.css', 'a.css'], split('d/_a.css', 'd/a.css')],
  ['a', ['a.scss', 'a/_index.scss'], file('d/a.scss')],
  ['a', ['a.css', 'a/_index.scss'], file('d/a.css')],
  ['a', ['a/_index.scss', 'a/index.scss'], split('d/a/_index.scss', 'd/a/index.scss')],
  ['a', ['a/_index.scss', 'a/index.css'], file('d/a/_index.scss')],
  ['a', ['a/index.sass'], file('d/a/index.sass')],
  ['a', ['a/_index.css'], file('d/a/_index.css')],
  ['a', ['_a/_index.scss'], unfollowed],
]);

rows('what is written', [
  ['_a', ['a.scss'], unfollowed],
  ['_a', ['a.scss', '_a.scss'], file('d/_a.scss')],
  ['a.scss', ['_a.scss'], file('d/_a.scss')],
  ['a.sass', ['_a.sass'], file('d/_a.sass')],
  ['a.sass', ['a.scss'], unfollowed],
  ['a.b', ['a.b.scss'], file('d/a.b.scss')],
  ['a', ['a.css.scss'], unfollowed],
  ['a.css', ['a.css.scss'], unfollowed],
  ['a.css.scss', ['a.css.scss'], file('d/a.css.scss')],
  ['a.scss', ['a.scss/_index.scss'], unfollowed],
  ['a.scss/', ['a.scss/_index.scss'], unfollowed],
  ['a/', ['a/_.scss', 'a/_index.scss'], file('d/a/_.scss')],
  ['.css', ['.css.scss', '.css', '_.css'], file('d/.css.scss')],
  ['A', ['a.scss'], unfollowed],
  ['a', ['A.scss'], unfollowed],
]);

rows('a path is a URL', [
  ['%61', ['a.scss'], file('d/a.scss')],
  ['a%20b', ['a b.scss'], file('d/a b.scss')],
  ['a b', ['a b.scss'], file('d/a b.scss')],
  ['a?x=1', ['a.scss'], file('d/a.scss')],
  ['a#x', ['a.scss'], file('d/a.scss')],
  ['b\\a', ['b/a.scss'], file('d/b/a.scss')],
  ['x/../a', ['a.scss'], file('d/a.scss')],
  ['b//a', ['b/a.scss'], file('d/b/a.scss')],
  ['.', ['_index.scss', '_d.scss'], file('d/_index.scss')],
  ['b/', ['b/_index.scss', 'b.scss'], file('d/b/_index.scss')],
  ['b/', ['b.scss'], unfollowed],
  ['#x', ['_x.scss'], unfollowed],
  ['a%', ['a.scss'], unfollowed],
  ['b%2fa', ['b/a.scss'], file('d/b/a.scss')],
  ['/d/a', ['a.scss'], outside],
]);

describe('.import files', () => {
  const both = ['d/a.scss', 'd/_a.import.scss'];
  it('are what @import asks for first', () => {
    expect(ask(both, 'a', imports)).toEqual(file('d/_a.import.scss'));
    expect(ask(both, 'a.scss', imports)).toEqual(file('d/_a.import.scss'));
    expect(ask(['d/a.scss', 'd/a.import.css'], 'a', imports)).toEqual(file('d/a.import.css'));
    expect(ask(['d/a.import.sass', 'd/a.import.scss'], 'a', imports)).toEqual(split('d/a.import.sass', 'd/a.import.scss'));
    expect(ask(['d/a/index.scss', 'd/a/index.import.scss'], 'a', imports)).toEqual(file('d/a/index.import.scss'));
    expect(ask(['d/a/index.scss', 'd/a/_index.import.sass'], 'a', imports)).toEqual(file('d/a/_index.import.sass'));
  });
  it('are not looked at by @use', () => {
    expect(ask(both, 'a')).toEqual(file('d/a.scss'));
    expect(ask(['d/_a.import.scss'], 'a')).toEqual(unfollowed);
    expect(ask(['d/_a.import.scss'], 'a.import')).toEqual(file('d/_a.import.scss'));
  });
});

describe('the root of the repository', () => {
  it('is a folder with an index of its own', () => {
    expect(ask(['_index.scss'], '..')).toEqual(file('_index.scss'));
    expect(ask(['a.scss'], 'a', { from: 'm.scss' })).toEqual(file('a.scss'));
  });
  it('is not climbed out of', () => {
    expect(ask([], '../../a')).toEqual(outside);
  });
});

describe('an address that names no file beside the sheet', () => {
  const manifests = {
    'package.json': '{"workspaces":["p/*"],"dependencies":{"lib":"1"}}',
    'p/base/package.json': '{"name":"@x/base"}',
  };
  const answer = (specifier) => ask(['p/base/_c.scss'], specifier, { manifests });
  it('is outside for a module of Sass, a scheme, a declared dependency and a name after ~ or pkg:', () => {
    for (const specifier of ['sass:math', 'hugo:vars', 'http://x/a', 'lib/a', '~other/a', 'pkg:other']) expect(answer(specifier)).toEqual(outside);
  });
  it('is unfollowed for a path, ~/, an unknown bare name and a package of the repository', () => {
    for (const specifier of ['./a', 'a', 'other/a', '~/a', '@x/base/d', '~@x/base/d', 'pkg:@x/base/d']) expect(answer(specifier)).toEqual(unfollowed);
  });
  it('never takes a declared dependency over a file beside the sheet', () => {
    expect(ask(['d/lib.scss'], 'lib', { manifests })).toEqual(file('d/lib.scss'));
  });
});

// Vite 8.4.5 has an order of its own for two files at one place; where it takes another file than Sass, there is no edge.
const VITE = { 'vite.config.ts': 'export default {};' };
const under = (title, table, options = {}) => rows(title, table, { ...options, manifests: VITE });
const BESIDE = ['a.scss', 'a.sass', 'a.css', 'a/index.scss', 'a/_index.scss', '_a.scss', '_a.sass', '_a.css'];

under('Vite takes the file Sass takes', [
  ['a', ['a.scss', 'a.css'], file('d/a.scss')],
  ['a', ['a.sass', 'a.css'], file('d/a.sass')],
  ['a', ['a.scss', 'a/_index.scss'], file('d/a.scss')],
  ['a', ['a.css', 'a/_index.scss'], file('d/a.css')],
  ['a', ['a.scss', '_a.css'], file('d/a.scss')],
  ['a', ['_a.scss', '_a.css'], file('d/_a.scss')],
  ['a', ['a/_index.scss'], file('d/a/_index.scss')],
  ['a', ['_a.sass'], file('d/_a.sass')],
  ['a.scss', ['_a.scss'], file('d/_a.scss')],
]);

under('Vite takes another file', [
  ['a', ['_a.scss', 'a.css'], split('d/_a.scss', 'd/a.css')],
  ['a', ['_a.sass', 'a.css'], split('d/_a.sass', 'd/a.css')],
  ['a', ['_a.scss', 'a/index.css'], split('d/_a.scss', 'd/a/index.css')],
  ['a', ['_a.scss', 'a/_index.scss'], split('d/_a.scss', 'd/a/_index.scss')],
  ['a', ['_a.sass', 'a/index.sass'], split('d/_a.sass', 'd/a/index.sass')],
  ['a', ['_a.css', 'a/_index.css'], split('d/_a.css', 'd/a/_index.css')],
  ['a', ['a/_index.scss', 'a/index.css'], split('d/a/_index.scss', 'd/a/index.css')],
  ['a/', ['a/_.scss', 'a/_index.scss'], split('d/a/_.scss', 'd/a/_index.scss')],
]);

under('.import files mean nothing to Vite', [
  ['a', ['a.import.scss', 'a.scss'], split('d/a.import.scss', 'd/a.scss')],
  ['a', ['_a.import.scss', 'a.scss'], split('d/_a.import.scss', 'd/a.scss')],
  ['a', ['a/_index.import.scss', 'a/_index.scss'], split('d/a/_index.import.scss', 'd/a/_index.scss')],
  ['a', ['_a.import.scss'], unfollowed],
], imports);

describe('under Vite, every pair of files at one place', () => {
  it('gives the file Sass takes, or none', () => {
    for (const one of BESIDE) {
      for (const two of BESIDE) {
        const pair = [`d/${one}`, `d/${two}`];
        const sass = ask(pair, 'a');
        const vite = ask(pair, 'a', { manifests: VITE });
        const first = BESIDE.find((f) => f === one || f === two);
        if (vite && 'file' in vite) expect([sass, vite.file]).toEqual([vite, `d/${first}`]);
      }
    }
  });
});

describe('a package under the conditions of its exports', () => {
  const manifests = (exports) => ({ 'package.json': '{"workspaces":["p/*"]}', 'p/b/package.json': JSON.stringify({ name: 'b', exports }) });
  const answer = (exports) => ask(['p/b/dev.scss', 'p/b/s.scss'], 'b', { manifests: manifests(exports) });
  it('gives no edge where a mode of a build tool leads elsewhere', () => {
    expect(answer({ '.': { development: './dev.scss', sass: './s.scss' } })).toEqual(split('p/b/dev.scss', 'p/b/s.scss'));
    expect(answer({ '.': { sass: './s.scss', default: './dev.scss' } })).toEqual(file('p/b/s.scss'));
  });
});

// webpack 5.114.2 with sass-loader 17.2.0: at a place it hands to Sass it asks `_a` with every ending and as a folder, and only then `a`.
describe('webpack, at a place it hands to Sass', () => {
  const texts = (manifests = {}) => ({ 'webpack.config.js': "const path = require('path');\nmodule.exports = { resolve: { alias: { '@': path.resolve(__dirname, 's'), one: path.resolve(__dirname, 's/a') } } };", 'package.json': '{"workspaces":["p/*"]}', 'p/b/package.json': '{"name":"b"}', ...manifests });
  const at = (files, options, manifests) => ['@/a', 'b/a', '/r/a'].map((specifier, i) => ask(files.map((f) => ['s/', 'p/b/', 'r/'][i] + f), specifier, { ...options, manifests: texts(Object.fromEntries(Object.entries(manifests ?? {}).map(([f, t]) => [['s/', 'p/b/', 'r/'][i] + f, t]))) }));
  const each = (answer) => ['s/', 'p/b/', 'r/'].map((dir) => ('file' in answer ? file(dir + answer.file) : answer.miss.split ? split(...answer.miss.split.map((f) => dir + f)) : answer));
  it('takes the file Sass takes, or there is no edge', () => {
    for (const files of [['a.scss', 'a.css'], ['a.scss', 'a/_index.scss']]) expect(at(files)).toEqual(each(file('a.scss')));
    for (const files of [['_a.scss', 'a.css'], ['_a.scss', '_a.css'], ['_a.scss', 'a/_index.scss']]) expect(at(files)).toEqual(each(file('_a.scss')));
    expect(at(['a/_index.scss', 'a/index.css'])).toEqual(each(file('a/_index.scss')));
    expect(at(['a.scss', '_a.css'])).toEqual(each(split('_a.css', 'a.scss')));
    expect(at(['a/index.scss', 'a/_index.css'])).toEqual(each(split('a/_index.css', 'a/index.scss')));
    expect(at(['a/_index.scss', 'a/index.import.scss'], imports)).toEqual(each(split('a/_index.scss', 'a/index.import.scss')));
    expect(at(['a/_index.scss', 'a/x.scss'], {}, { 'a/package.json': '{"sass":"x.scss"}' })).toEqual(each(split('a/_index.scss', 'a/x.scss')));
    expect(at(['a/x.scss'], {}, { 'a/package.json': '{"sass":"x.scss"}' })).toEqual(each(file('a/x.scss')));
  });
  it('adds no _ to the target of an alias for one name', () => {
    expect(ask(['s/_a.scss', 's/a.css'], 'one', { manifests: texts() })).toEqual(split('s/_a.scss', 's/a.css'));
    expect(ask(['s/a.scss', 's/_a.css'], 'one', { manifests: texts() })).toEqual(file('s/a.scss'));
  });
  it('leaves the place beside the sheet to Sass', () => {
    expect(ask(['d/a.scss', 'd/_a.css'], 'a', { manifests: texts() })).toEqual(file('d/a.scss'));
  });
});

describe('a load path', () => {
  const LOADS = { 'vite.config.ts': 'export default { css: { preprocessorOptions: { scss: { loadPaths: ["lp", "two"] } } } };' };
  it('is searched by Sass itself, so every pair of files gives what Sass alone takes', () => {
    for (const options of [{}, imports]) {
      for (const one of [...BESIDE, '_a.import.scss']) {
        for (const two of BESIDE) {
          const found = ask([`lp/${one}`, `lp/${two}`], 'a', { ...options, manifests: LOADS });
          expect(found).toEqual(ask([`lp/${one}`, `lp/${two}`], '../lp/a', options));
        }
      }
    }
  });
  it('gives no sheet a package.json names, and the search goes on to the next', () => {
    expect(ask(['lp/a/x.scss', 'two/_a.scss'], 'a', { manifests: { ...LOADS, 'lp/a/package.json': '{"sass":"x.scss"}' } })).toEqual(file('two/_a.scss'));
  });
  it('comes after a package of the repository that holds nothing for the address', () => {
    const answer = (manifest, specifier, files = []) => ask(['lp/b/_index.scss', 'lp/b/_c.scss', ...files], specifier, { manifests: { ...LOADS, 'package.json': '{"workspaces":["p/*"]}', 'p/b/package.json': JSON.stringify({ name: 'b', ...manifest }) } });
    expect(answer({}, 'b/c')).toEqual(file('lp/b/_c.scss'));
    expect(answer({ main: 'i.js' }, 'b')).toEqual(file('lp/b/_index.scss'));
    expect(answer({ exports: { '.': './i.js' } }, 'b')).toEqual(file('lp/b/_index.scss'));
    expect(answer({}, 'b/c', ['p/b/c.scss'])).toEqual(file('p/b/c.scss'));
    // A build may write the sheet the package names.
    expect(answer({ sass: 'dist/i.scss' }, 'b')).toEqual(unfollowed);
    expect(answer({ exports: { './d': './d.scss' } }, 'b/c')).toEqual(unfollowed);
    expect(answer({}, 'pkg:b/c')).toEqual(unfollowed);
  });
  it('costs a list and a name one search, whatever the number of sheets', () => {
    const lists = JSON.stringify(Array.from({ length: 50 }, (_, i) => `lp${i}`));
    const sheets = Array.from({ length: 20000 }, (_, i) => `d${i % 100}/s${i}.scss`);
    const view = listedFileView(['vite.config.ts', 'lp49/_a.scss', ...sheets], () => `export default { css: { preprocessorOptions: { scss: { loadPaths: ${lists} } } } };`);
    let asked = 0;
    const counted = { ...view, isFile: (f) => (asked++, view.isFile(f)), isDirectory: (f) => view.isDirectory(f), read: (f) => view.read(f), list: (f) => view.list(f), exists: (f) => view.exists(f) };
    const packages = makeTsResolveDeps(counted);
    const deps = { files: counted, packages, project: makeStyleProject(counted, packages) };
    for (const fromFile of sheets) expect(resolveScssLoad({ specifier: 'a', fromFile, language: 'scss', callForm: 'sass-use' }, deps).file).toBe('lp49/_a.scss');
    expect(asked < 40 * sheets.length).toBe(true);
  });
});

describe('a folder whose package.json names the sheet', () => {
  const answer = (manifest, tools, files = [], specifier = 'a') => ask(['d/a/x.scss', ...files], specifier, { manifests: { 'd/a/package.json': JSON.stringify(manifest), ...tools } });
  const WEBPACK = { 'webpack.config.js': "const path = require('path');\nmodule.exports = { resolve: { alias: { a: path.resolve(__dirname, 's') } } };" };
  const bare = { 'webpack.config.js': 'module.exports = {};' };
  it('leads to that sheet where every configured tool takes it', () => {
    for (const tools of [VITE, bare, { ...VITE, ...bare }]) for (const manifest of [{ sass: 'x.scss' }, { style: './x.scss', main: 'i.js' }]) expect(answer(manifest, tools)).toEqual(file('d/a/x.scss'));
    expect(answer({ main: 'x.scss' }, bare)).toEqual(file('d/a/x.scss'));
    expect(answer({ exports: { sass: './x.scss' } }, VITE)).toEqual(file('d/a/x.scss'));
  });
  it('leads nowhere where one does not, the sheet is not there or is named without its ending', () => {
    expect(answer({ main: 'x.scss' }, { ...VITE, ...bare })).toEqual(unfollowed);
    for (const tools of [VITE, bare]) for (const manifest of [{ sass: 'gone.scss' }, { sass: 'x' }, {}]) expect(answer(manifest, tools)).toEqual(unfollowed);
    expect(answer({ sass: 'x.scss' }, {})).toEqual(unfollowed);
    expect(answer({ exports: { './z': './x.scss' } }, VITE, ['d/a/index.scss'])).toEqual(unfollowed);
  });
  it('comes after an alias under webpack, and before it under Vite', () => {
    expect(answer({ sass: 'x.scss' }, WEBPACK, ['s/index.scss'])).toEqual(file('s/index.scss'));
    expect(answer({ sass: 'x.scss' }, { ...WEBPACK, ...VITE }, ['s/index.scss'])).toEqual(split('d/a/x.scss', 's/index.scss'));
  });
});

describe('an alias that two configured tools do not share', () => {
  const vite = (alias) => ({ 'vite.config.js': `import path from 'node:path';\nexport default { resolve: { alias: { ${alias} } } };` });
  const webpack = (alias) => ({ 'webpack.config.js': `const path = require('path');\nmodule.exports = { resolve: { alias: { ${alias} } } };` });
  const at = (key, folder) => `'${key}': path.resolve(__dirname, '${folder}')`;
  const ui = { 'package.json': '{"workspaces":["p/*"]}', 'p/ui/package.json': '{"name":"ui"}' };
  const files = ['s/a.scss', 't/a.scss', 'p/ui/a.scss'];
  it('is ambiguous where the other tool takes another file', () => {
    expect(ask(files, 'ui/a', { manifests: { ...ui, ...vite(at('ui', 's')), ...webpack('') } })).toEqual(split('p/ui/a.scss', 's/a.scss'));
    expect(ask(files, 'ui/a', { manifests: { ...ui, ...vite(''), ...webpack(at('ui', 's')) } })).toEqual(split('p/ui/a.scss', 's/a.scss'));
    expect(ask(files, 'x/a', { manifests: { ...vite(at('x', 's')), ...webpack(at('x', 't')) } })).toEqual(split('s/a.scss', 't/a.scss'));
    expect(ask(files, '/x/a', { manifests: { ...vite(at('/x', 's')), ...webpack(at('/x', 't')) } })).toEqual(split('s/a.scss', 't/a.scss'));
    expect(ask(files, '~x/a', { manifests: { ...vite(at('~x', 's')), ...webpack(at('x', 't')) } })).toEqual(split('s/a.scss', 't/a.scss'));
  });
  it('is the file of the one tool that finds any', () => {
    expect(ask(files, 'x/a', { manifests: { ...vite(at('x', 's')), ...webpack('') } })).toEqual(file('s/a.scss'));
    expect(ask(files, 'x/a', { manifests: { ...vite(''), ...webpack(at('x', 's')) } })).toEqual(file('s/a.scss'));
    expect(ask([], 'x/a', { manifests: { ...vite(at('x', 's')), ...webpack('') } })).toEqual(unfollowed);
  });
  it('is unfollowed where the other tool may take what is not seen', () => {
    expect(ask(files, 'x/a', { manifests: { 'package.json': '{"dependencies":{"x":"1"}}', ...vite(at('x', 's')), ...webpack('') } })).toEqual(unfollowed);
    expect(ask(files, 'x/a', { manifests: { ...vite(at('x', 's')), ...webpack('...more') } })).toEqual(unfollowed);
  });
  it('takes no relative address, not even with a key such as ./x', () => {
    for (const tools of [vite(at('./x', 's')), webpack(at('./x', 's')), { ...vite(at('./x', 's')), ...webpack(at('./x', 's')) }]) expect(ask(files, './x/a', { manifests: tools })).toEqual(unfollowed);
  });
  it('does not matter beside the sheet, where Sass looks first', () => {
    expect(ask(['d/x/a.scss', ...files], 'x/a', { manifests: { ...vite(at('x', 's')), ...webpack('') } })).toEqual(file('d/x/a.scss'));
  });
});

describe('~/ under webpack', () => {
  const texts = { 'webpack.config.js': "const path = require('path');\nmodule.exports = { resolve: { alias: { '~': path.resolve(__dirname, 's') } } };" };
  it('is read from the root and then through an alias', () => {
    expect(ask(['a.scss', 's/a.scss'], '~/a', { manifests: texts })).toEqual(file('a.scss'));
    expect(ask(['s/a.scss'], '~/a', { manifests: texts })).toEqual(file('s/a.scss'));
    expect(ask(['a.scss', 's/a.scss'], '~/a', { manifests: { ...texts, ...VITE } })).toEqual(unfollowed);
  });
});

describe('the sheet a package names', () => {
  const answer = (manifest, files, tools = {}) => ask(files.map((f) => `p/b/${f}`), 'b', { manifests: { 'package.json': '{"workspaces":["p/*"]}', 'p/b/package.json': JSON.stringify({ name: 'b', ...manifest }), ...tools } });
  it('is none where the field leaves the ending out, whatever index stands beside', () => {
    expect(answer({ sass: 'x' }, ['x.scss', 'index.scss'])).toEqual(unfollowed);
  });
  it('is that of main only where the tool reads main', () => {
    expect(answer({ main: 'x.scss' }, ['x.scss', 'index.scss'], VITE)).toEqual(split('p/b/index.scss', 'p/b/x.scss'));
    expect(answer({ main: 'x.scss' }, ['x.scss', 'index.scss'], { 'webpack.config.js': 'module.exports = {};' })).toEqual(file('p/b/x.scss'));
    expect(answer({ main: 'x.scss' }, ['x.scss'], VITE)).toEqual(file('p/b/x.scss'));
  });
});

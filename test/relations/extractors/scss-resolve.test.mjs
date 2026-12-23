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

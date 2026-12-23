// The table "Which file Less loads" of docs/languages/less.md, row by row and for each tool, on lists of files written by hand, and what the resolver answers where no tool finds anything.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { listedFileView } from '@chrisdudek/runes/relations';
import { lessImportOf, resolveLessImport } from '../../../dist/relations/extractors/less-resolve.mjs';

const deps = (files, manifests = {}, packages = {}) => ({
  files: listedFileView([...files, ...Object.keys(manifests)], (p) => manifests[p]),
  packageOf: (specifier) => packages[specifier.split('/')[0]],
});
const use = (specifier, callForm = 'less-import') => ({ specifier, fromFile: 'd/m.less', language: 'less', callForm });
const file = (f) => ({ file: f });
const split = (...files) => ({ miss: { split: files } });
const unfollowed = { miss: 'unfollowed' };
const outside = { miss: 'outside' };

/** [address, files under `d/`, Less alone, webpack, Vite]; `-` finds nothing. */
const TABLE = [
  ['a', ['a.less', 'a.css'], 'a.less', 'a.less', 'a.less'],
  ['a', ['a.css'], '-', 'a.css', 'a.css'],
  ['a', ['a'], '-', '-', 'a'],
  ['a', ['a', 'a.less'], 'a.less', 'a.less', 'a'],
  ['a', ['a', 'a.css'], '-', '-', 'a'],
  ['a', ['a/index.less'], '-', 'a/index.less', '-'],
  ['a', ['a/index.css'], '-', 'a/index.css', '-'],
  ['a', ['a.css', 'a/index.less'], '-', 'a.css', 'a.css'],
  ['a/', ['a.less', 'a/index.less'], '-', 'a/index.less', '-'],
  ['a.less', ['a.less.less'], '-', 'a.less.less', 'a.less.less'],
  ['jquery.ui', ['jquery.ui.less'], '-', 'jquery.ui.less', 'jquery.ui.less'],
  ['jquery.ui', ['jquery.ui', 'jquery.ui.less'], 'jquery.ui', 'jquery.ui', 'jquery.ui'],
  ['t-3.3', ['t-3.3.less'], 't-3.3.less', 't-3.3.less', 't-3.3.less'],
  ['a.CSS', ['a.CSS'], '-', '-', 'a.CSS'],
  ['x\\y', ['x/y.less'], 'x/y.less', 'x/y.less', 'x/y.less'],
  ['a?v=1', ['a.less'], 'a.less', 'a.less', '-'],
  ['a#f', ['a.less'], 'a.less', 'a.less', '-'],
  ['~a', ['a.less'], '-', '-', '-'],
  ['~a', ['~a.less'], '~a.less', '-', '~a.less'],
  ['~./a', ['a.less'], '-', 'a.less', '-'],
  ['lib/a', ['lib/a.less'], 'lib/a.less', 'lib/a.less', 'lib/a.less'],
  ['/a.less', ['a.less'], '-', '-', '-'],
  ['#/a.less', ['#/a.less'], '-', '-', '-'],
];

describe('which file each tool finds beside the file', () => {
  for (const [specifier, files, ...wanted] of TABLE) {
    it(`"${specifier}" over ${files.join(', ')}`, () => {
      const answers = ['less', 'webpack', 'vite'].map((tool) => {
        const found = lessImportOf(use(specifier), [tool], deps(files.map((f) => `d/${f}`)));
        return 'file' in found ? found.file.slice(2) : '-';
      });
      expect(answers).toEqual(wanted);
    });
  }
});

describe('`inline` adds nothing to the name', () => {
  const inline = (files) => ['less', 'webpack', 'vite'].map((tool) => lessImportOf(use('a', 'less-inline'), [tool], deps(files)));
  it('takes the exact file', () => expect(inline(['d/a', 'd/a.less'])).toEqual([file('d/a'), file('d/a'), file('d/a')]));
  it('still adds `.less` in the look of a build tool', () => expect(inline(['d/a.less'])).toEqual([unfollowed, file('d/a.less'), file('d/a.less')]));
});

describe('a folder with a package.json', () => {
  const ask = (tool, manifest, files) => lessImportOf(use('a'), [tool], deps(files.map((f) => `d/a/${f}`), { 'd/a/package.json': JSON.stringify(manifest) }));
  it('gives the stylesheet of `less`, then `style`, then `main`', () => {
    for (const tool of ['webpack', 'vite']) {
      expect(ask(tool, { less: 't.less', style: 'u.less' }, ['t.less', 'u.less'])).toEqual(file('d/a/t.less'));
      expect(ask(tool, { style: 't', main: 'u.less' }, ['t.less', 'u.less'])).toEqual(file('d/a/t.less'));
      expect(ask(tool, { main: 't' }, ['t.less', 'index.less'])).toEqual(file('d/a/t.less'));
    }
  });
  it('is unfollowed where a field names a stylesheet that is not there, or `main` a script', () => {
    expect(ask('webpack', { less: 't.less' }, ['index.less'])).toEqual(unfollowed);
    expect(ask('webpack', { style: 't' }, ['index.less'])).toEqual(unfollowed);
    expect(ask('webpack', { main: 'index.js' }, ['index.js', 'index.less'])).toEqual(unfollowed);
  });
  it('gives webpack alone the index where no field names anything', () => {
    expect(ask('webpack', { main: 'gone.js' }, ['index.less'])).toEqual(file('d/a/index.less'));
    expect(ask('webpack', {}, ['index.less'])).toEqual(file('d/a/index.less'));
    expect(ask('vite', {}, ['index.less'])).toEqual(unfollowed);
  });
});

describe('what is said without a search, and when nothing is found', () => {
  const ask = (specifier, packages) => resolveLessImport(use(specifier), deps(['d/a.less'], {}, packages));
  const rows = [
    ['https://x/a.less', outside],
    ['//cdn/a.less', outside],
    ['npm://pkg/a', outside],
    ['Magento_Theme::a.less', unfollowed],
    ['../lib/*.less', unfollowed],
    ['../../a', outside],
    ['../node_modules/p/a', outside],
    ['~bootstrap/less/a', outside],
    ['~/a', outside],
    ['~./none', unfollowed],
    ['/a.less', outside],
    ['none', unfollowed],
    ['#/a.less', unfollowed],
  ];
  for (const [specifier, answer] of rows) it(`"${specifier}"`, () => expect(ask(specifier)).toEqual(answer));
  it('tells a declared dependency from a package of the repository', () => {
    expect(ask('bootstrap/less/a', { bootstrap: 'outside' })).toEqual(outside);
    expect(ask('npm://ui/a', { ui: 'repository' })).toEqual(unfollowed);
    expect(ask('~ui/a', { ui: 'repository' })).toEqual(unfollowed);
  });
  it('names every file the tools take, sorted', () => {
    expect(resolveLessImport(use('a'), deps(['d/a', 'd/a.less']))).toEqual(split('d/a', 'd/a.less'));
  });
  it('asks all three tools without a configuration', () => {
    expect(resolveLessImport(use('a'), deps(['d/a']))).toEqual(file('d/a'));
    expect(resolveLessImport(use('a'), deps(['d/a/index.less']))).toEqual(file('d/a/index.less'));
  });
});

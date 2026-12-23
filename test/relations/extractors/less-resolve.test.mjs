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
  ['x\\y', ['x/y.css'], '-', '-', '-'],
  ['x\\y', ['x/y/index.less'], '-', '-', '-'],
  ['~x\\y', ['x/y.less'], '-', '-', '-'],
  ['~x\\y', ['~x/y.less'], '~x/y.less', '-', '~x/y.less'],
  ['a?v=1', ['a.less'], 'a.less', 'a.less', '-'],
  ['a#f', ['a.less'], 'a.less', 'a.less', '-'],
  ['~a', ['a.less'], '-', '-', '-'],
  ['~a', ['~a.less'], '~a.less', '-', '~a.less'],
  ['~a', ['a/index.less'], '-', '-', '-'],
  ['~@s/a', ['@s/a.less', '@s/a/index.less'], '-', '-', '-'],
  ['~a/b', ['a/b.less'], '-', 'a/b.less', '-'],
  ['~a/b', ['a/b.css'], '-', 'a/b.css', '-'],
  ['~a/b', ['a/b.less', '~a/b.less'], '~a/b.less', '~a/b.less', '~a/b.less'],
  ['~@s/a/b', ['@s/a/b.less'], '-', '@s/a/b.less', '-'],
  ['c~a', ['a.less', 'c~a.less'], 'c~a.less', 'c~a.less', 'c~a.less'],
  ['c~a', ['a.less'], '-', 'a.less', '-'],
  ['~./a', ['a.less'], '-', 'a.less', '-'],
  ['~.', ['index.less'], '-', 'index.less', '-'],
  ['~', ['index.less'], '-', 'index.less', '-'],
  ['~#/a', ['a.less', '#/a.less'], '-', '-', '-'],
  ['.', ['index.less'], '-', 'index.less', '-'],
  ['a/..', ['index.less'], '-', 'index.less', '-'],
  ['a;b', ['a;b.less'], '-', 'a;b.less', 'a;b.less'],
  ['a;b', ['a;b', 'a;b.less'], 'a;b', 'a;b', 'a;b'],
  ['a.', ['a.', 'a..less'], 'a.', 'a.', 'a.'],
  ['a', ['a/index', 'a/index.css'], '-', '-', '-'],
  ['a', ['a/index', 'a/index.less'], '-', 'a/index.less', '-'],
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
  it('is the exact name for webpack in the place behind a `~` too', () => {
    expect(lessImportOf(use('~a/b', 'less-inline'), ['webpack'], deps(['d/a/b', 'd/a/b.less']))).toEqual(file('d/a/b'));
  });
  const inline = (files) => ['less', 'webpack', 'vite'].map((tool) => lessImportOf(use('a', 'less-inline'), [tool], deps(files)));
  it('takes the exact file', () => expect(inline(['d/a', 'd/a.less'])).toEqual([file('d/a'), file('d/a'), file('d/a')]));
  it('still adds `.less` in the look of a build tool', () => expect(inline(['d/a.less'])).toEqual([unfollowed, file('d/a.less'), file('d/a.less')]));
});

describe('an address that names the folder of the file', () => {
  it('is the file named as that folder first, as Less adds its ending to the whole place', () => {
    for (const tool of ['less', 'webpack', 'vite']) expect(lessImportOf(use('.'), [tool], deps(['d.less', 'd/index.less']))).toEqual(file('d.less'));
  });
  it('is the folder alone for webpack, behind a `~` at the start', () => {
    expect(lessImportOf(use('~.'), ['webpack'], deps(['d.less', 'd/index.less']))).toEqual(file('d/index.less'));
    for (const address of ['~', 'c~.']) expect(lessImportOf(use(address), ['webpack'], deps(['d.less', 'd/index.less']))).toEqual(file('d.less'));
  });
  it('is the folder of a file at the root of the repository', () => {
    for (const address of ['.', './', 'a/..', 'a/../']) expect(lessImportOf({ ...use(address), fromFile: 'm.less' }, ['webpack'], deps(['index.less']))).toEqual(file('index.less'));
    for (const address of ['..', '../']) expect(lessImportOf(use(address), ['webpack'], deps(['index.less']))).toEqual(file('index.less'));
  });
  it('is the folder at the root of the repository, where a field names it', () => {
    for (const own of ['..', '../', './..']) expect(lessImportOf(use('a'), ['webpack'], deps(['d/index.less'], { 'd/a/package.json': `{"less":"${own}"}` }))).toEqual(file('d/index.less'));
    for (const own of ['../..', '../../']) expect(lessImportOf(use('a'), ['webpack'], deps(['index.less'], { 'd/a/package.json': `{"less":"${own}"}` }))).toEqual(file('index.less'));
    for (const own of ['.', './']) expect(lessImportOf(use('../'), ['webpack'], deps(['index.less'], { 'package.json': `{"less":"${own}"}` }))).toEqual(file('index.less'));
  });
  it('is outside where it is the folder above the repository', () => {
    for (const address of ['..', '../', '../..']) expect(resolveLessImport({ ...use(address), fromFile: 'm.less' }, deps(['index.less']))).toEqual({ miss: 'outside' });
  });
  it('is the index alone at the root of the repository', () => {
    expect(lessImportOf(use('..'), ['webpack'], deps(['.less', 'index.less']))).toEqual(file('index.less'));
  });
});

describe('a folder with a package.json', () => {
  /** [fields, files under `d/a/`, webpack, Vite]; `-` finds nothing. Asked of the tools themselves. */
  const FOLDERS = [
    [{ less: 't.less', style: 'u.less' }, ['t.less', 'u.less'], 't.less', 't.less'],
    [{ style: 't', main: 'u.less' }, ['t.less', 'u.less'], 't.less', 't.less'],
    [{ main: 't' }, ['t.less', 'index.less'], 't.less', 't.less'],
    [{ less: 't' }, ['t.css', 'index.less'], 't.css', 't.css'],
    // A field that names a file which is not there is passed over: the next one counts, then the index for webpack alone.
    [{ less: 'gone.less', style: 'u.css' }, ['u.css', 'index.less'], 'u.css', 'u.css'],
    [{ less: 'gone.less', main: 'u.less' }, ['u.less', 'index.less'], 'u.less', 'u.less'],
    [{ less: 'gone.less' }, ['index.less'], 'index.less', '-'],
    [{ style: 'gone' }, ['index.css'], 'index.css', '-'],
    [{ main: 'gone.js' }, ['index.less'], 'index.less', '-'],
    [{}, ['index.less'], 'index.less', '-'],
    [{ less: 5, style: ['u.css'], main: '' }, ['u.css', 'index.less'], 'index.less', '-'],
    // `less` and `style` count with any ending.
    [{ less: 't.txt' }, ['t.txt', 'index.less'], 't.txt', 't.txt'],
    [{ less: 't' }, ['t', 't.less'], 't.less', 't'],
    [{ less: 't' }, ['t', 'index.less'], '-', 't'],
    // webpack alone reads a folder a field names, its own fields first.
    [{ less: 's' }, ['s/index.less', 'index.less'], 's/index.less', '-'],
    [{ less: 's/' }, ['s/index.less', 's.less'], 's/index.less', 's.less'],
    [{ less: './' }, ['index.less'], 'index.less', '-'],
    [{ less: 's' }, ['s.less', 's/index.less'], 's.less', 's.less'],
  ];
  const ask = (tool, manifest, files, more = {}) => lessImportOf(use('a'), [tool], deps(files.map((f) => `d/a/${f}`), { 'd/a/package.json': typeof manifest === 'string' ? manifest : JSON.stringify(manifest), ...more }));
  for (const [manifest, files, ...wanted] of FOLDERS) {
    it(`${JSON.stringify(manifest)} over ${files.join(', ')}`, () => {
      const answers = ['webpack', 'vite'].map((tool) => {
        const found = ask(tool, manifest, files);
        return 'file' in found ? found.file.slice(4) : '-';
      });
      expect(answers).toEqual(wanted);
    });
  }
  it('is unfollowed where `main` names a script, for every tool that asks it', () => {
    for (const tool of ['webpack', 'vite']) expect(ask(tool, { main: 'index.js' }, ['index.js', 'index.less'])).toEqual(unfollowed);
    expect(resolveLessImport(use('a'), deps(['d/a/m.js', 'd/a/index.less'], { 'd/a/package.json': '{"main":"m.js"}' }))).toEqual(unfollowed);
  });
  it('gives the index without a configuration, where webpack alone finds something', () => {
    expect(resolveLessImport(use('a'), deps(['d/a/index.less'], { 'd/a/package.json': '{"less":"gone.less"}' }))).toEqual(file('d/a/index.less'));
  });
  it('is unfollowed where Vite would read `exports`', () => {
    expect(resolveLessImport(use('a'), deps(['d/a/e.less', 'd/a/index.less'], { 'd/a/package.json': '{"exports":"./e.less"}' }))).toEqual(unfollowed);
    expect(resolveLessImport(use('a'), deps(['d/a/e.less', 'd/a/s.css'], { 'd/a/package.json': '{"exports":"./e.less","style":"s.css"}' }))).toEqual(file('d/a/s.css'));
  });
  it('gives nothing where its package.json cannot be read, and the index where it holds no fields', () => {
    for (const tool of ['webpack', 'vite']) expect(ask(tool, '{ "less": ', ['index.less'])).toEqual(unfollowed);
    expect(ask('webpack', 'null', ['index.less'])).toEqual(file('d/a/index.less'));
  });
  it('is the file named as the folder, where a field names the folder itself and Vite is asked', () => {
    const named = (tool) => lessImportOf(use('a/'), [tool], deps(['d/a.less', 'd/a/t.css', 'd/a/index.less'], { 'd/a/package.json': '{"less":"./","style":"t.css"}' }));
    expect(['webpack', 'vite'].map(named)).toEqual([file('d/a/t.css'), file('d/a.less')]);
  });
  it('passes over a field that names the folder itself, for webpack', () => {
    for (const own of ['.', './']) expect(lessImportOf(use('a/'), ['webpack'], deps(['d/a.less', 'd/a/index.less'], { 'd/a/package.json': `{"less":"${own}"}` }))).toEqual(file('d/a/index.less'));
  });
  it('is unfollowed where `main` names a folder whose own `main` names a script', () => {
    expect(ask('webpack', { main: 's' }, ['s/x.js', 'index.less'], { 'd/a/s/package.json': '{"main":"x.js"}' })).toEqual(unfollowed);
  });
  it('gives nothing where fields name each other round, which webpack refuses', () => {
    expect(ask('webpack', { less: 's' }, ['index.css', 's/index.less'], { 'd/a/s/package.json': '{"less":".."}' })).toEqual(unfollowed);
    expect(ask('webpack', { less: '../b' }, ['index.less'], { 'd/b/package.json': '{"less":"../a"}' })).toEqual(unfollowed);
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
  it('is unfollowed for a name of Magento, a pattern and nothing at all, whatever stands beside the file', () => {
    for (const [specifier, beside] of [['M::a', 'd/M::a.less'], ['b*', 'd/b*.less'], ['?x', 'd/index.less']]) expect(resolveLessImport(use(specifier), deps([beside]))).toEqual(unfollowed);
  });
  it('names every file the tools take, sorted', () => {
    expect(resolveLessImport(use('a'), deps(['d/a', 'd/a.less']))).toEqual(split('d/a', 'd/a.less'));
  });
  it('asks all three tools without a configuration', () => {
    expect(resolveLessImport(use('a'), deps(['d/a']))).toEqual(file('d/a'));
    expect(resolveLessImport(use('a'), deps(['d/a/index.less']))).toEqual(file('d/a/index.less'));
  });
});

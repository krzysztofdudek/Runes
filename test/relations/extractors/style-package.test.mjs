import { describe, it, expect } from '../../helpers/expect.mjs';
import { listedFileView } from '@chrisdudek/runes/relations';
import { bothFound, pickStyleTarget, resolveStylePackage, stylesheetOfFolder } from '../../../dist/relations/extractors/style-package.mjs';
import { lookupSass } from '../../../dist/relations/extractors/scss-resolve.mjs';
import { makeTsResolveDeps } from '../../../dist/relations/extractors/typescript-resolve.mjs';

const ENDINGS = ['.css', '.scss', '.sass'];

const css = (files) => ({
  conditions: ['style', 'default'],
  disputedConditions: ['import'],
  spellings: (subpath) => [[subpath]],
  fields: ['style', 'main'],
  endings: ENDINGS,
  adds: '.css',
  disputedField: 'css',
  index: 'index.css',
  lookup: (place) => {
    const file = [place, `${place}.css`].find((candidate) => files.isFile(candidate));
    return file === undefined ? undefined : { file };
  },
});

// What Sass asks: its conditions and fields, a path under each spelling a load of it may have, and its own lookup.
const sass = (files) => ({
  conditions: ['sass', 'style', 'default'],
  spellings: (subpath) => {
    if (subpath === '.') return [['.']];
    const slash = subpath.lastIndexOf('/') + 1;
    const names = [subpath, `${subpath.slice(0, slash)}_${subpath.slice(slash)}`];
    return [names, names.flatMap((name) => [`${name}.scss`, `${name}.sass`]), names.map((name) => `${name}.css`)];
  },
  fields: ['sass', 'style', 'main'],
  endings: ENDINGS,
  index: 'index',
  lookup: (place) => lookupSass(files, place, false, false),
});

/** What a package `p` in `p/` gives to `specifier`, asked from `a/m`. `files` are paths in `p/`. */
function give(ask, manifest, files, specifier = 'p') {
  const contents = new Map([['p/package.json', JSON.stringify({ name: 'p', ...manifest })], ['a/m', ''], ...files.map((file) => [`p/${file}`, ''])]);
  const view = listedFileView(contents.keys(), (file) => contents.get(file));
  return resolveStylePackage(specifier, 'a/m', ask(view), view, makeTsResolveDeps(view));
}

const file = (name) => ({ file: `p/${name}` });
const split = (...names) => ({ miss: { split: names.map((name) => `p/${name}`) } });
const UNFOLLOWED = { miss: 'unfollowed' };
const NOTHING = { miss: 'nothing' };

describe('the stylesheet of a package, asked as CSS asks', () => {
  it('is no answer for a name the repository does not hold', () => {
    expect(give(css, {}, [], 'bootstrap/a.css')).toBe(undefined);
    expect(give(css, {}, [], '@scope')).toBe(undefined);
  });
  it('comes from the condition of exports that stands first in the file', () => {
    const exports = { '.': { import: './a.js', default: './d.css', style: './s.css' } };
    expect(give(css, { exports }, ['a.js', 'd.css', 's.css'])).toEqual(file('d.css'));
    expect(give(css, { exports: { sass: './s.scss', style: ['./s.css'] } }, ['s.scss', 's.css'])).toEqual(file('s.css'));
  });
  it('is not a script, a path exports does not list or a target outside the package', () => {
    expect(give(css, { exports: { default: './index.js' } }, ['index.js', 'index.css'])).toEqual(NOTHING);
    expect(give(css, { exports: { './a': './a.css' } }, ['a.css', 'b.css'], 'p/b.css')).toEqual(NOTHING);
    expect(give(css, { exports: { './*': './src/*' } }, ['b.css'], 'p/../b.css')).toEqual(NOTHING);
    expect(give(css, { exports: { '.': { style: null, default: './a.css' } } }, ['a.css'])).toEqual(NOTHING);
  });
  it('comes from a pattern of exports', () => {
    expect(give(css, { exports: { './*': './src/*' } }, ['src/a.css'], 'p/a.css')).toEqual(file('src/a.css'));
  });
  it('comes from style, then main when it names a stylesheet, then index.css', () => {
    expect(give(css, { style: 's.css', main: 'm.css' }, ['s.css', 'm.css', 'index.css'])).toEqual(file('s.css'));
    expect(give(css, { main: 'm.css' }, ['m.css', 'index.css'])).toEqual(file('m.css'));
    expect(give(css, { main: 'm.js' }, ['m.js', 'index.css'])).toEqual(file('index.css'));
    expect(give(css, {}, [])).toEqual(NOTHING);
  });
  it('is not replaced when a field names a file that is not there', () => {
    expect(give(css, { style: 'dist/s.css' }, ['index.css'])).toEqual(UNFOLLOWED);
  });
  it('is unfollowed when exports names a file that is not there', () => {
    expect(give(css, { exports: './dist/s.css' }, ['index.css'])).toEqual(UNFOLLOWED);
  });
  it('is split by a condition only some tools hold, unless it leads to a script', () => {
    const exports = { import: './i.css', style: './s.css' };
    expect(give(css, { exports }, ['i.css', 's.css'])).toEqual(split('i.css', 's.css'));
    expect(give(css, { exports: { ...exports, import: './s.css' } }, ['s.css'])).toEqual(file('s.css'));
    expect(give(css, { exports: { import: './i.js', style: './s.css' } }, ['i.js', 's.css'])).toEqual(file('s.css'));
    expect(give(css, { exports: { import: './i.css' } }, ['i.css'])).toEqual(UNFOLLOWED);
  });
  it('takes the ending added to a target and to a field', () => {
    expect(give(css, { exports: { './*': './src/*' } }, ['src/a.css'], 'p/a')).toEqual(file('src/a.css'));
    expect(give(css, { style: 'd/s' }, ['d/s.css', 'index.css'])).toEqual(file('d/s.css'));
    expect(give(css, { style: 'd' }, ['d/index.css'])).toEqual(file('d/index.css'));
    expect(give(css, { style: 'd/s' }, ['index.css'])).toEqual(UNFOLLOWED);
  });
  it('is split between main without its ending and the index, and a script in main is passed over', () => {
    expect(give(css, { main: 'd/m' }, ['d/m.css', 'index.css'])).toEqual(split('d/m.css', 'index.css'));
    expect(give(css, { main: 'd/m' }, ['d/m.css'])).toEqual(file('d/m.css'));
    expect(give(css, { main: 'd/m' }, ['d/m.js', 'index.css'])).toEqual(file('index.css'));
  });
  it('is split by a css field that names another file, and lost when only css names one', () => {
    expect(give(css, { css: 'w.css', style: 's.css' }, ['w.css', 's.css'])).toEqual(split('s.css', 'w.css'));
    expect(give(css, { css: './s.css', style: 's.css' }, ['s.css'])).toEqual(file('s.css'));
    expect(give(css, { css: 'w.css' }, ['w.css'])).toEqual(UNFOLLOWED);
    expect(give(css, { css: 'dist/w.css', style: 's.css' }, ['s.css'])).toEqual(UNFOLLOWED);
  });
  it('is found in the folder of a package without exports', () => {
    expect(give(css, {}, ['a/b.css'], 'p/a/b')).toEqual(file('a/b.css'));
    expect(give(css, {}, ['a/b.css'], 'p/a/none.css')).toEqual(NOTHING);
  });
});

describe('the stylesheet of a package, asked as Sass asks', () => {
  it('comes from the sass condition and the sass field', () => {
    expect(give(sass, { exports: { sass: './a.scss', default: './a.css' } }, ['a.scss', 'a.css'])).toEqual(file('a.scss'));
    expect(give(sass, { sass: 's.scss', style: 's.css' }, ['s.scss', 's.css'])).toEqual(file('s.scss'));
    expect(give(sass, { main: 'index.js' }, ['index.js', '_index.scss'])).toEqual(file('_index.scss'));
  });
  it('is found under the spellings of a path in exports, the first group that holds one', () => {
    const exports = { './*': './src/*' };
    expect(give(sass, { exports }, ['src/_a.scss', 'src/a.css'], 'p/a')).toEqual(file('src/_a.scss'));
    expect(give(sass, { exports }, ['src/_a.scss', 'src/a.scss'], 'p/a')).toEqual(split('src/_a.scss', 'src/a.scss'));
    expect(give(sass, { exports: { './a.scss': './x.scss' } }, ['x.scss'], 'p/a')).toEqual(file('x.scss'));
  });
  it('is found by its own lookup in a package without exports', () => {
    expect(give(sass, {}, ['lib/_a.scss'], 'p/lib/a')).toEqual(file('lib/_a.scss'));
    expect(give(sass, {}, ['_a.scss', 'a.scss'], 'p/a')).toEqual(split('_a.scss', 'a.scss'));
  });
});

describe('the stylesheet of a folder named by its path', () => {
  const ORDERS = [['style', 'main'], ['main'], ['style']];
  const folder = (manifest, names, orders = ORDERS) => {
    const view = listedFileView(names.map((name) => `p/${name}`), () => '');
    return stylesheetOfFolder(manifest, 'p', orders, css(view), view);
  };
  it('is the one every order of the fields leads to, or a split', () => {
    expect(folder({ style: 's.css' }, ['s.css'])).toEqual(file('s.css'));
    expect(folder({ main: 'm.css' }, ['m.css'])).toEqual(file('m.css'));
    expect(folder({ style: 's.css' }, ['s.css', 'index.css'])).toEqual(split('index.css', 's.css'));
    expect(folder({ style: 's.css', main: 'm.css' }, ['s.css', 'm.css'])).toEqual(split('m.css', 's.css'));
    expect(folder({ style: 's.css' }, ['s.css', 'index.css'], [['style', 'main']])).toEqual(file('s.css'));
  });
  it('is split by exports where no field names one, and by the css field', () => {
    expect(folder({ exports: './e.css' }, ['e.css', 'index.css'])).toEqual(split('e.css', 'index.css'));
    expect(folder({ exports: './e.css', style: 's.css' }, ['e.css', 's.css'])).toEqual(file('s.css'));
    expect(folder({ exports: './e.js' }, ['e.js', 'index.css'])).toEqual(file('index.css'));
    expect(folder({ css: 'w.css', style: 's.css' }, ['w.css', 's.css'])).toEqual(split('s.css', 'w.css'));
  });
});

describe('two readings of one address', () => {
  it('give the file one of them finds, both files, or nothing where one is lost', () => {
    expect(bothFound(file('a'), NOTHING)).toEqual(file('a'));
    expect(bothFound(file('b'), split('a', 'c'))).toEqual(split('a', 'b', 'c'));
    expect(bothFound(file('a'), UNFOLLOWED)).toEqual(UNFOLLOWED);
    expect(bothFound(NOTHING, NOTHING)).toEqual(NOTHING);
  });
});

describe('the target of exports', () => {
  it('is read through conditions nested a hundred thousand deep', () => {
    let value = './a.css';
    for (let i = 0; i < 100_000; i++) value = { style: value };
    expect(pickStyleTarget(value, ['style'])).toBe('./a.css');
  });
});

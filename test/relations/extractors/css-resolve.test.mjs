import { describe, it, expect } from '../../helpers/expect.mjs';
import { listedFileView } from '@chrisdudek/runes/relations';
import { fileLookup, resolveCssAddress, resolveCssPath } from '../../../dist/relations/extractors/css-resolve.mjs';
import { makeStyleProject } from '../../../dist/relations/extractors/style-project.mjs';
import { makeTsResolveDeps } from '../../../dist/relations/extractors/typescript-resolve.mjs';

const UNFOLLOWED = { miss: 'unfollowed' };
const OUTSIDE = { miss: 'outside' };
const file = (path) => ({ file: path });
const split = (...paths) => ({ miss: { split: paths } });

const members = (alias) => `resolve: { alias: { ${Object.entries(alias).map(([key, folder]) => `'${key}': path.resolve(__dirname, '${folder}')`).join(', ')} } }`;
const vite = (alias = {}) => ({ 'vite.config.ts': `import path from 'node:path';\nexport default { ${members(alias)} };` });
const webpack = (alias = {}) => ({ 'webpack.config.js': `const path = require('path');\nmodule.exports = { ${members(alias)} };` });

/** The resolver over a repository of `files`, empty ones, and `texts`; `count` grows with every question to the view. */
function repository(files, texts = {}) {
  const view = listedFileView([...files, ...Object.keys(texts)], (path) => texts[path] ?? '');
  const count = { asked: 0, read: 0 };
  const counted = Object.fromEntries(Object.entries(view).map(([name, ask]) => [name, (path) => (count[name === 'read' ? 'read' : 'asked']++, ask(path))]));
  const packages = makeTsResolveDeps(counted);
  const deps = { files: counted, packages, project: makeStyleProject(counted, packages) };
  const use = (specifier, callForm, fromFile) => ({ specifier, fromFile, language: 'css', callForm });
  return {
    count,
    sheet: (specifier, callForm = 'style-import', fromFile = 'a/x.css') => resolveCssPath(use(specifier, callForm, fromFile), deps),
    image: (specifier) => resolveCssAddress(use(specifier, 'url', 'a/x.css'), deps, fileLookup(counted)),
  };
}

describe('an address of composes and @value', () => {
  it('asks an alias before the root and the packages, and never public/', () => {
    const files = ['s/b.css', 'other/b.css', 'public/s/b.css', 'src/s/b.css'];
    expect(repository(files, webpack({ '/s': 'other' })).sheet('/s/b.css', 'style-from')).toEqual(file('other/b.css'));
    expect(repository(files, vite()).sheet('/s/b.css', 'style-from')).toEqual(file('s/b.css'));
    expect(repository(files, webpack({ '~': 'src' })).sheet('~/s/b.css', 'style-from')).toEqual(file('src/s/b.css'));
    expect(repository(['src/b.css', 'other/b.css'], webpack({ '~x': 'src', x: 'other' })).sheet('~x/b.css', 'style-from')).toEqual(file('src/b.css'));
  });
});

describe('an address with ~', () => {
  const files = ['src/b.css', 'other/b.css'];
  it('is an alias for it as written to Vite, and the name after it to webpack', () => {
    const alias = { '~x': 'src', x: 'other' };
    expect(repository(files, vite(alias)).sheet('~x/b.css')).toEqual(file('src/b.css'));
    expect(repository(files, webpack(alias)).sheet('~x/b.css')).toEqual(file('other/b.css'));
    expect(repository(files, { ...vite(alias), ...webpack(alias) }).sheet('~x/b.css')).toEqual(split('other/b.css', 'src/b.css'));
    expect(repository(files, webpack({ '~x': 'src' })).sheet('~x/b.css')).toEqual(file('src/b.css'));
  });
  it('from the root is no address of a Vite project without an alias', () => {
    expect(repository(['s/b.css'], vite()).sheet('~/s/b.css')).toEqual(UNFOLLOWED);
    expect(repository(['s/b.css'], webpack()).sheet('~/s/b')).toEqual(file('s/b.css'));
  });
  it('is outside when the repository holds nothing of that name, unless an alias cannot be read', () => {
    expect(repository([]).sheet('~bootstrap/b.css')).toEqual(OUTSIDE);
    expect(repository([], { 'webpack.config.js': 'module.exports = { resolve: { alias: make() } };' }).sheet('~bootstrap/b.css')).toEqual(UNFOLLOWED);
  });
});

describe('an address an alias takes', () => {
  it('names no other file when nothing is at the target', () => {
    expect(repository(['a/p/b.css', 'src/c.css'], vite({ p: 'src' })).sheet('p/b.css')).toEqual(UNFOLLOWED);
    expect(repository(['src/c.css'], vite({ p: 'src' })).sheet('p/b.css')).toEqual(UNFOLLOWED);
  });
  it('goes before a folder beside the sheet, in webpack for all but a bare @import', () => {
    const files = ['a/p/b.css', 'src/b.css'];
    for (const [tool, ofImport] of [[vite({ p: 'src' }), 'src/b.css'], [webpack({ p: 'src' }), 'a/p/b.css']]) {
      const { sheet, image } = repository(files, tool);
      expect(sheet('p/b.css')).toEqual(file(ofImport));
      expect(sheet('p/b.css', 'style-from')).toEqual(file('src/b.css'));
      expect(image('p/b.css')).toEqual(file('src/b.css'));
      expect(sheet('./p/b.css')).toEqual(file('a/p/b.css'));
    }
  });
  it('may be a relative one, and then goes before the folder in both tools', () => {
    const keys = { './p': 'src', '../q': 'src' };
    for (const texts of [vite(keys), webpack(keys), { ...vite(keys), ...webpack(keys) }]) {
      const { sheet, image } = repository(['a/p/b.css', 'q/b.css', 'src/b.css', 'a/p/c.css'], texts);
      for (const address of ['./p/b.css', '../q/b.css']) for (const answer of [sheet(address), sheet(address, 'style-from'), image(address)]) expect(answer).toEqual(file('src/b.css'));
      for (const answer of [sheet('./p/c.css'), sheet('./p/c.css', 'style-from'), image('./p/c.css')]) expect(answer).toEqual(UNFOLLOWED);
    }
  });
  it('with no file at its target ends the search, but for css-loader with a bare name after from', () => {
    const files = ['a/p/b.css'];
    expect(repository(files, vite({ p: 'src' })).sheet('p/b.css', 'style-from')).toEqual(UNFOLLOWED);
    expect(repository(files, webpack({ p: 'src' })).sheet('p/b.css', 'style-from')).toEqual(file('a/p/b.css'));
    expect(repository(files, webpack({ p: 'src' })).image('p/b.css')).toEqual(UNFOLLOWED);
  });
  it('is one of its own tool alone where two are configured', () => {
    const files = ['a/p/b.css', 'src/b.css', 'other/b.css', 's/b.css'];
    expect(repository(files, { ...vite({ p: 'src' }), ...webpack() }).image('p/b.css')).toEqual(split('a/p/b.css', 'src/b.css'));
    expect(repository(files, { ...vite({ p: 'src' }), ...webpack({ p: 'other' }) }).image('p/b.css')).toEqual(split('other/b.css', 'src/b.css'));
    expect(repository(files, { ...vite({ '/s': 'src' }), ...webpack() }).image('/s/b.css')).toEqual(split('s/b.css', 'src/b.css'));
    expect(repository(files, { ...vite({ '~s': 'src' }), ...webpack({ s: 'other' }) }).image('~s/b.css')).toEqual(split('other/b.css', 'src/b.css'));
  });
});

describe('the address of an image, by the same steps', () => {
  it('names the exact file and never a folder', () => {
    const { image } = repository(['a/i.png', 'a/f/index.css', 'a/g.css']);
    expect(image('i.png?v=1')).toEqual(file('a/i.png'));
    for (const address of ['./i', './f', './g', 'f/', 'none.png']) expect(image(address)).toEqual(UNFOLLOWED);
  });
  it('is found from the root, through an alias, after a ~ and in a package', () => {
    const texts = { 'p/package.json': '{"name":"p"}', 'q/package.json': '{"name":"q","exports":{"./i.png":"./d/i.png"}}' };
    const { image } = repository(['s/i.png', 'src/i.png', 'p/i.png', 'q/i.png', 'q/d/i.png'], { ...webpack({ '@': 'src' }), ...texts });
    expect(image('/s/i.png')).toEqual(file('s/i.png'));
    expect(image('~/s/i.png')).toEqual(file('s/i.png'));
    expect(image('@/i.png')).toEqual(file('src/i.png'));
    expect(image('~p/i.png')).toEqual(file('p/i.png'));
    expect(image('q/i.png')).toEqual(file('q/d/i.png'));
  });
  it('from the root asks an alias first in both tools, and public/ before it in Vite', () => {
    const files = ['s/i.png', 'other/i.png'];
    for (const tool of [vite, webpack]) expect(repository(files, tool({ '/s': 'other' })).image('/s/i.png')).toEqual(file('other/i.png'));
    expect(repository([...files, 'public/s/i.png'], vite({ '/s': 'other' })).image('/s/i.png')).toEqual(file('public/s/i.png'));
  });
  it('is no package because its name is bare, unless a package.json declares it', () => {
    const { image } = repository([], { 'package.json': '{"dependencies":{"icons":"1"}}' });
    expect(image('icons/i.png')).toEqual(OUTSIDE);
    expect(image('img/i.png')).toEqual(UNFOLLOWED);
  });
});

describe('the work of the search', () => {
  it('reads a configuration once and asks a few names for each address', () => {
    const sheets = Array.from({ length: 5000 }, (_, i) => `src/d${i % 100}/s${i}.css`);
    const { count, sheet } = repository(sheets, vite(Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`@k${i}`, `src/d${i}`]))));
    sheets.forEach((from, i) => expect(sheet(`@k${i % 100}/s${i}.css`, 'style-import', from)).toEqual(file(from)));
    expect(count.read).toBe(1);
    expect(count.asked < 10 * sheets.length).toBe(true);
  });
  it('does not grow with the length of an address', () => {
    for (const long of ['b/'.repeat(32_768), `~${'b'.repeat(65_536)}`, `/${'b/'.repeat(32_768)}`, `~/${'b/'.repeat(32_768)}`, '%41'.repeat(21_845), '.'.repeat(65_536)]) {
      const { count, sheet } = repository(['a/x.css'], vite());
      sheet(long);
      expect(count.asked < 100).toBe(true);
    }
  });
});

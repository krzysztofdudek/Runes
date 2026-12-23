// An `import` inside a page: the forms of the import map and of the two sets of rules that the catalogue cases do not hold. What Chromium and Vite 8 do with them was asked of both.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { listedFileView, makeResolvePathToFile } from '@chrisdudek/runes/relations';
import { resolvePageImport } from '../../../dist/relations/extractors/html-module-resolve.mjs';

const PAGE = 'app/index.html';
const FILES = ['app/a.js', 'app/b/a.js', 'app/t.js', 'b/a.js', 'c/a.js', 'c/x/a.js', 't.js', 'public/t.js', 'app/index.js'];
const map = (body, attributes = '') => `<script type="importmap"${attributes}>${typeof body === 'string' ? body : JSON.stringify(body)}</script>`;
const module = '<script type="module"></script>';

function deps(page, extra = {}) {
  const contents = { [PAGE]: page, ...extra };
  const reads = [];
  const view = listedFileView([...FILES, ...Object.keys(contents)], (file) => contents[file] ?? '');
  return { reads, files: { ...view, isFile: (file) => view.isFile(file), read: (file) => (reads.push(file), view.read(file)) }, nearestPackageJson: () => undefined, asTypeScript: () => ({ miss: 'outside' }) };
}
const answer = (page, specifier, extra, callForm) => resolvePageImport({ specifier, fromFile: PAGE, callForm }, deps(page, extra));

const file = (path) => ({ file: path });
const outside = { miss: 'outside' };
const unfollowed = { miss: 'unfollowed' };
const toB = { imports: { m: '../b/a.js' } };

const ROWS = [
  ['a map that is no JSON', map('{"imports":{},}'), 'm', unfollowed],
  ['a relative import beside a map that is no JSON', map('{'), './a.js', file('app/a.js')],
  ['a map whose integrity is no object', map({ ...toB, integrity: [] }), 'm', unfollowed],
  ['a map whose scopes are no object', map({ ...toB, scopes: [] }), 'm', unfollowed],
  ['two maps: the first wins', map(toB) + map({ imports: { m: '../c/a.js' } }), 'm', file('b/a.js')],
  ['an exact key of the second map beats a shorter one of the first', map({ imports: { 'm/': '../c/' } }) + map({ imports: { 'm/a.js': '../b/a.js' } }), 'm/a.js', file('b/a.js')],
  ['a key that ends in /', map({ imports: { 'm/': '../b/' } }), 'm/a.js', file('b/a.js')],
  ['a key that ends in / with a value that does not', map({ imports: { 'm/': '../b' } }), 'm/a.js', unfollowed],
  ['what follows such a key leaves the value', map({ imports: { 'm/': '../c/x/' } }), 'm/../a.js', unfollowed],
  ['a map in a comment', `<!--${map(toB)}-->`, 'm', outside],
  ['a map in a template', `<template>${map(toB)}</template>`, 'm', outside],
  ['a map in math', `<math>${map(toB)}</math>`, 'm', outside],
  ['a map in svg', `<svg>${map(toB)}</svg>`, 'm', file('b/a.js')],
  ['a type with white space', `<script type=" importmap">${JSON.stringify(toB)}</script>`, 'm', outside],
  ['a type in capitals', `<script type="ImportMap">${JSON.stringify(toB)}</script>`, 'm', file('b/a.js')],
  ['a map with a src', map(toB, ' src="m.json"'), 'm', outside],
  ['a map nobody closed', `<script type="importmap">${JSON.stringify(toB)}`, 'm', outside],
  ['a map after a module script', module + map(toB), 'm', unfollowed],
  ['a filled in name', map(toB), '{{ url }}', unfollowed],
  ['a name with two dots alone', '', '..', unfollowed],
  ['a node built-in', '', 'node:fs', outside],
  ['the key ./a.js asked from another folder', map({ imports: { './a.js': '../b/a.js' } }), '../app/a.js', file('b/a.js')],
  ['a key from the start of the site, asked from the folder', map({ imports: { '/app/a.js': '../b/a.js' } }), './a.js', unfollowed],
  ['a key from the folder, asked from the start of the site', map({ imports: { './a.js': '../b/a.js' } }), '/app/a.js', unfollowed],
  ['a key of a folder of the site', map({ imports: { '/app/': '../b/' } }), './a.js', unfollowed],
  ['the start of the site as a key', map({ imports: { '/': '../b/' } }), './a.js', unfollowed],
  ['a key of the site that cannot be this file', map({ imports: { '/other.js': '../b/a.js' } }), './a.js', file('app/a.js')],
  ['require of a file', '', './a.js', file('app/a.js'), {}, 'require'],
  ['require without an ending', '', './a', unfollowed, {}, 'require'],
  ['require from the start of the site', '', '/app/a.js', unfollowed, {}, 'require'],
  ['require asks no map', map({ imports: { './a.js': '../b/a.js' } }), './a.js', file('app/a.js'), {}, 'require'],
  ['/t.js under Vite in both folders', '', '/t.js', { miss: { split: ['public/t.js', 't.js'] } }, { 'vite.config.js': 'export default {}' }],
  ['a name of the map under Vite', map(toB), 'm', unfollowed, { 'vite.config.js': '' }],
  ['the start of the site under an outside base', '<base href="https://a.b/">', '/t.js', outside, { 'vite.config.js': '' }],
  ['a relative import under an outside base', '<base href="https://a.b/">', './a.js', unfollowed],
];

describe('HTML: what an import of a page names', () => {
  for (const [what, page, specifier, expected, extra, callForm] of ROWS) {
    it(what, () => expect(answer(page, specifier, extra, callForm)).toEqual(expected));
  }

  it('a page is read once for all its imports', () => {
    const given = deps(map(toB) + module);
    for (let i = 0; i < 200; i++) for (const specifier of ['m', './a.js', `n${i}`]) resolvePageImport({ specifier, fromFile: PAGE }, given);
    expect(given.reads.filter((each) => each === PAGE).length).toBe(1);
  });

  it('new URL in a script of a page with a base is not followed', () => {
    const resolve = (page) => makeResolvePathToFile('/nowhere', undefined, undefined, { files: listedFileView([PAGE, 'app/a.js'], () => page) });
    expect(resolve('')('./a.js', PAGE, 'javascript', false, undefined, 'new-url')).toBe('app/a.js');
    expect(resolve('<base href="b/">').explainMiss('./a.js', PAGE, 'javascript', false, undefined, 'new-url')).toBe('unfollowed');
  });
});

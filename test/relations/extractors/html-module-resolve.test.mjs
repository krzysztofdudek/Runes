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
  return { reads, files: { ...view, isFile: (file) => view.isFile(file), read: (file) => (reads.push(file), view.read(file)) }, nearestPackageJson: () => undefined, viteName: () => ({ miss: 'outside' }), sourceOf: () => undefined };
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
  ['of one key written in two ways the last holds', map({ imports: { './a.js': '../c/a.js', '../app/a.js': '../b/a.js' } }), './a.js', file('b/a.js')],
  ['a key that a browser writes another way', map({ imports: { './x/%2e%2e/ü a.js': '../b/a.js' } }), './%C3%BC%20a.js', file('b/a.js')],
  ['a letter written as a code is another address', map({ imports: { './%61.js': '../b/a.js' } }), './a.js', file('app/a.js')],
  ['two slashes are another address', map({ imports: { './/a.js': '../b/a.js' } }), './a.js', file('app/a.js')],
  ['a query is a part of the address', map({ imports: { './a.js': '../b/a.js' } }), './a.js?x', file('app/a.js')],
  ['the folder above as a key', map({ imports: { '../': '../c/' } }), './a.js', unfollowed],
  ['a key that climbs above the repository', map({ imports: { '../../t.js': '../b/a.js' } }), '../t.js', unfollowed],
  ['a specifier that climbs above the repository, with a map', map(toB), '../../t.js', unfollowed],
  ['a specifier that climbs above the repository, without one', '', '../../t.js', outside],
  ['a key that ends in /, asked as it is, with a file as its value', map({ imports: { 'm/': '../b/a.js' } }), 'm/', unfollowed],
  ['a longer key without a value blocks', map({ imports: { 'm/': '../c/', 'm/x/': null } }), 'm/x/a.js', unfollowed],
  ['a key without a value in the first of two maps', map({ imports: { m: null } }) + map(toB), 'm', unfollowed],
  ['an address of another host, written another way', map({ imports: { 'https://X.test:443/a.js': '../b/a.js' } }), 'https://x.test/a.js', file('b/a.js')],
  ['data: has no beginnings', map({ imports: { 'data:text/': '../b/' } }), 'data:text/a.js', outside],
  ['//host/ is no folder of the site', map({ imports: { '//b/a.js': '../b/a.js' } }), '/b/a.js', unfollowed],
  ['//host/ takes the scheme of the page', map({ imports: { '//x.test/a.js': '../b/a.js' } }), 'http://x.test/a.js', unfollowed],
  ['a key that a scope holds as an address', map({ scopes: { './': { './': '../b/' } } }), './a.js', unfollowed],
  ['a script that imports before the map', '<script>import("m")</script>' + map(toB), 'm', unfollowed],
  ['a map with an href, which is none in svg', `<svg>${map(toB, ' href="m.json"')}</svg>`, 'm', unfollowed],
  ['a key of a map under a base', '<base href="b/">' + map({ imports: { '/t.js': './a.js' } }), '/t.js', unfollowed],
  ['a relative key of a map under a base', '<base href="b/">' + map({ imports: { './a.js': './a.js' } }), '/b/c.js', unfollowed, { 'vite.config.js': '', 'b/c.js': '' }],
  ['an address of another host that a map under a base holds', '<base href="b/">' + map({ imports: { 'https://x.test/a.js': './a.js' } }), 'https://x.test/a.js', unfollowed],
  ['a page outside the root of Vite follows its map', map(toB), 'm', file('b/a.js'), { 'vite.config.js': 'export default { root: "web" }' }],
  ['a page outside the root of Vite adds no ending', '', './a', unfollowed, { 'vite.config.js': 'export default { root: "web" }' }],
  ['the start of the site for a page outside the root of Vite', '', '/t.js', unfollowed, { 'vite.config.js': 'export default { root: "web" }' }],
  ['a map that is a list', map('[]'), 'm', unfollowed],
  ['a map whose imports are text', map({ imports: 'ab' }), 'm', unfollowed],
  ['a map with a scope that is no object', map({ ...toB, scopes: { './': [] } }), 'm', unfollowed],
  ['a map after a script that imports nothing', '<script>var a = 1;</script>' + map(toB), 'm', file('b/a.js')],
  ['a style of the type of a map', `<style type="importmap">${JSON.stringify(toB)}</style>`, 'm', outside],
  ['a map with an xlink:href', `<svg>${map(toB, ' xlink:href="m.json"')}</svg>`, 'm', unfollowed],
  ['a key with a host that is none', map({ imports: { '//[/a.js': '../b/a.js', m: '../b/a.js' } }), 'm', file('b/a.js')],
  ['what follows a key is an address that is none', map({ imports: { 'm/': '../b/' } }), 'm/http://[', unfollowed],
  ['a value that is no address of a host', map({ imports: { 'm/': 'https://:x:/' } }), 'm/a.js', unfollowed],
  ['a host behind a tab', map({ imports: { '/\t/[/a.js': '../b/a.js' } }), '/\t/b/a.js', outside],
  ['a value with a fragment', map({ imports: { m: '../b/a.js#h' } }), 'm', file('b/a.js')],
  ['a key from the start of the site, asked as one', map({ imports: { '/t.js': '../b/a.js' } }), '/t.js', file('b/a.js')],
  ['the same beside a folder of the page as a key', map({ imports: { '/t.js': '../b/a.js', './x/': '../c/' } }), '/t.js', unfollowed],
  ['a folder of the site that is none of the page', map({ imports: { '/root/': '../b/' } }), './a.js', file('app/a.js')],
  ['a specifier and a key that climb above the repository', map({ imports: { '../../t.js': '../b/a.js' } }), '../../t.js', unfollowed],
  ['an address of another host with a code in it', '', 'https://x.test/a%20b.js', outside],
  ['an address of another host under a base', '<base href="b/">', 'https://x.test/a.js', outside],
  ['the same in a scope of the map', '<base href="b/">' + map({ scopes: { './': { 'https://x.test/a.js': './a.js' } } }), 'https://x.test/a.js', unfollowed],
  ['a host under Vite', '', '//x.test/a.js', outside, { 'vite.config.js': '' }],
  ['the start of the site under a base and Vite, without an ending', '<base href="/">', '/app/t', file('app/t.js'), { 'vite.config.js': '' }],
  ['require of a name with an ending', '', 'a.js', unfollowed, {}, 'require'],
  ['require under a base', '<base href="b/">', './a.js', unfollowed, {}, 'require'],
  ['require above the repository', '', '../../a.js', unfollowed, {}, 'require'],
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

/** What an `import` written in `app/index.html` of a Vite project leads to. */
function underVite(texts, specifier, page = PAGE) {
  const all = { 'vite.config.js': 'export default {};', ...texts, [page]: texts[page] ?? '' };
  const resolve = makeResolvePathToFile('/nowhere', undefined, undefined, { files: listedFileView(Object.keys(all), (each) => all[each]) });
  return resolve(specifier, page, 'javascript') ?? resolve.explainMiss(specifier, page, 'javascript');
}
const workspace = (manifest, files, more = {}) => ({
  'package.json': '{"workspaces":["packages/*"]}',
  'packages/b/package.json': JSON.stringify({ name: '@acme/b', ...manifest }),
  ...Object.fromEntries(files.map((each) => [`packages/b/${each}`, ''])),
  ...more,
});

// The answer of Vite 8, of its server and its build; `unfollowed` where the two differ or a setting decides.
const PACKAGES = [
  ['types and default', { exports: { '.': { types: './s.ts', default: './i.js' } } }, 'i.js'],
  ['require before import', { exports: { require: './r.js', import: './i.js' } }, 'i.js'],
  ['browser before default', { exports: { browser: './w.js', default: './i.js' } }, 'w.js'],
  ['module', { exports: { module: './m.js', import: './i.js' } }, 'm.js'],
  ['a condition of its own', { exports: { source: './s.ts', default: './i.js' } }, 'i.js'],
  ['node', { exports: { node: './r.js', default: './i.js' } }, 'i.js'],
  ['a condition with nothing to enter', { exports: { browser: { require: './r.js' }, import: './i.js' } }, 'i.js'],
  ['the server and the build differ', { exports: { development: './m.js', default: './i.js' } }, undefined],
  ['types alone', { exports: { types: './s.ts' } }, undefined],
  ['of a list the first entry', { exports: ['./no.js', './i.js'] }, undefined],
  ['a target without its ending', { exports: './i' }, 'i.js'],
  ['types and main', { types: './s.ts', main: './i.js' }, 'i.js'],
  ['module and main', { module: './m.js', main: './i.js' }, 'm.js'],
  ['an empty module', { module: '', main: './i.js' }, 'i.js'],
  ['browser and main', { browser: './w.js', main: './i.js' }, 'w.js'],
  ['browser and module alike', { browser: './m.js', module: './m.js' }, 'm.js'],
  ['a list of one', { exports: ['./i.js'] }, 'i.js'],
  ['nothing for a browser', { exports: { browser: null, default: './i.js' } }, undefined],
  ['exports without a value', { exports: null, main: './i.js' }, 'i.js'],
  ['browser and module', { browser: './w.js', module: './m.js' }, undefined],
  ['jsnext:main', { 'jsnext:main': './m.js', main: './i.js' }, 'm.js'],
  ['files put in the place of others', { browser: { './i.js': './w.js' }, main: './i.js' }, undefined],
  ['types without main', { types: './s.ts' }, undefined],
  ['a main that is not there', { main: './no.js' }, undefined],
];

describe('HTML: what Vite takes for an import of a page', () => {
  for (const [what, manifest, expected] of PACKAGES) {
    it(`a package: ${what}`, () => expect(underVite(workspace(manifest, ['i.js', 's.ts', 'r.js', 'w.js', 'm.js']), '@acme/b')).toBe(expected === undefined ? 'unfollowed' : `packages/b/${expected}`));
  }

  it('a package: its index, a path inside it, and the source of a built file', () => {
    expect(underVite(workspace({}, ['index.ts']), '@acme/b')).toBe('packages/b/index.ts');
    expect(underVite(workspace({}, ['index.ts', 'x.ts']), '@acme/b/x.js')).toBe('packages/b/x.ts');
    expect(underVite(workspace({ browser: { './x.js': './w.js' } }, ['x.js', 'w.js']), '@acme/b/x.js')).toBe('unfollowed');
    expect(underVite(workspace({ exports: { '.': './i.js' } }, ['i.js', 'x.js']), '@acme/b/x.js')).toBe('unfollowed');
    expect(underVite(workspace({}, ['index.ts'], { 'packages/b.ts': '' }), '@acme/b')).toBe('packages/b/index.ts');
    expect(underVite(workspace({ exports: { './*': './*.js' } }, ['i.js']), '@acme/b/i')).toBe('packages/b/i.js');
    expect(underVite(workspace({ main: './i.js' }, ['i.js'], { 'vite.config.js': 'export default { resolve: { alias: { vue: "@acme/b" } } };' }), 'vue')).toBe('packages/b/i.js');
    expect(underVite({ 'a/package.json': '{"name":"@acme/b"}', 'a/index.js': '', 'b/package.json': '{"name":"@acme/b"}', 'b/index.js': '' }, '@acme/b')).toBe('unfollowed');
    const built = { 'packages/b/tsconfig.json': '{"compilerOptions":{"rootDir":"src","outDir":"dist"}}' };
    expect(underVite(workspace({ main: './dist/i.js' }, ['src/i.ts'], built), '@acme/b')).toBe('packages/b/src/i.ts');
    expect(underVite(workspace({ exports: { types: './dist/s.d.ts', default: './dist/i.js' } }, ['src/i.ts', 'src/s.ts'], built), '@acme/b')).toBe('packages/b/src/i.ts');
  });

  it('a package: settings of Vite that choose another file', () => {
    const own = workspace({ exports: { source: './s.ts', default: './i.js' } }, ['i.js', 's.ts']);
    expect(underVite({ ...own, 'vite.config.js': 'export default { resolve: { conditions: ["source"] } };' }, '@acme/b')).toBe('unfollowed');
    expect(underVite({ ...workspace({ exports: './i.js' }, ['i.js']), 'vite.config.js': 'export default { resolve: { conditions: ["source"] } };' }, '@acme/b')).toBe('packages/b/i.js');
    const fields = workspace({ custom: './s.js', main: './i.js' }, ['i.js', 's.js']);
    expect(underVite({ ...fields, 'vite.config.js': 'export default { resolve: { mainFields: ["custom"] } };' }, '@acme/b')).toBe('unfollowed');
    const endings = { 'vite.config.js': 'export default { resolve: { extensions: [".x.js", ".js"] } };', 'app/a.js': '' };
    expect(underVite(endings, './a')).toBe('app/a.js');
    expect(underVite({ ...endings, 'app/a.x.js': '' }, './a')).toBe('unfollowed');
    expect(underVite({ ...endings, 'lib/index.js': '', 'lib/index.x.js': '' }, '../lib')).toBe('unfollowed');
  });

  it('no name of a tsconfig, which Vite does not read', () => {
    const paths = (map) => ({ 'tsconfig.json': JSON.stringify({ compilerOptions: { paths: map } }) });
    expect(underVite({ ...paths({ '@/*': ['./b/*'] }), 'b/a.ts': '' }, '@/a')).toBe('unfollowed');
    expect(underVite(workspace({ main: './i.js' }, ['i.js', 's.ts'], paths({ '@acme/b': ['./packages/b/s.ts'] })), '@acme/b')).toBe('unfollowed');
    expect(underVite(workspace({ main: './i.js' }, ['i.js'], paths({ '@acme/b': ['./packages/b/i.js'] })), '@acme/b')).toBe('packages/b/i.js');
    expect(underVite({ ...paths({ '@/*': ['./b/*'] }), 'vite.config.js': 'export default { resolve: { alias: { "@": "/c" } } };', 'b/a.ts': '', 'c/a.ts': '' }, '@/a')).toBe('c/a.ts');
    expect(underVite(workspace({ main: './i.js' }, ['i.js'], { 'tsconfig.json': '{"compilerOptions":{"baseUrl":"types"}}', 'types/@acme/b.ts': '' }), '@acme/b')).toBe('unfollowed');
    expect(underVite(workspace({ main: './i.js' }, ['i.js'], { 'tsconfig.json': '{"extends":"./no.json"}' }), '@acme/b')).not.toBe('packages/b/i.js');
    expect(underVite({ 'tsconfig.json': '{"compilerOptions":{"rootDirs":["app","gen"],"moduleSuffixes":[".ios",""]}}', 'gen/x.ts': '', 'app/y.ios.ts': '' }, './x')).toBe('unfollowed');
    expect(underVite({ 'tsconfig.json': '{"compilerOptions":{"moduleSuffixes":[".ios",""]}}', 'app/y.ios.ts': '', 'app/y.ts': '' }, './y')).toBe('app/y.ts');
  });

  it('a name of the package itself', () => {
    const own = { 'package.json': '{"imports":{"#x":{"types":"./s.ts","default":"./b/a.js"}}}', 's.ts': '', 'b/a.js': '' };
    expect(underVite(own, '#x')).toBe('b/a.js');
    expect(underVite(own, '#y')).toBe('unfollowed');
  });

  it('a folder by its package.json and its index, after a file of its name', () => {
    expect(underVite({ 'lib/package.json': '{"types":"./s.ts","main":"./m.js"}', 'lib/s.ts': '', 'lib/m.js': '', 'lib/index.js': '' }, '../lib')).toBe('lib/m.js');
    expect(underVite({ 'lib/package.json': '{"type":"module"}', 'lib/index.js': '' }, '../lib')).toBe('lib/index.js');
    expect(underVite({ 'lib/package.json': '{"main":', 'lib/index.js': '' }, '../lib')).toBe('unfollowed');
    expect(underVite({ 'lib/package.json': '{"main":"../../x.js"}', 'lib/index.js': '', 'x.js': '' }, '../lib')).toBe('unfollowed');
    expect(underVite({ 'lib/package.json': '{"main":"x"}', 'lib/x/package.json': '{"main":"m.js"}', 'lib/x/index.js': '', 'lib/x/m.js': '' }, '../lib')).toBe('lib/x/index.js');
    expect(underVite({ 'lib.ts': '', 'lib/index.js': '' }, '../lib')).toBe('lib.ts');
    expect(underVite({ 'lib.ts': '', 'lib/index.js': '' }, '../lib/')).toBe('lib/index.js');
    expect(underVite({ 'index.js': '' }, '..')).toBe('index.js');
    expect(underVite({ 'vite.config.js': 'export default { root: "app" };', 'app/index.js': '' }, '/')).toBe('app/index.js');
  });

  it('the file as it is named, and no file of types', () => {
    expect(underVite({ 'app/x.d.ts': '', 'app/x/index.js': '' }, './x')).toBe('app/x/index.js');
    expect(underVite({ 'app/t.tsx': '' }, './t.js')).toBe('app/t.tsx');
    expect(underVite({ 'app/a b.js': '' }, './a%20b.js')).toBe('unfollowed');
    expect(underVite({ 'app/x/a.js': '' }, './x\\a.js')).toBe('unfollowed');
    expect(underVite({}, '../../a.js')).toBe('outside');
    expect(underVite({}, '../node_modules/a/b.js')).toBe('outside');
    expect(underVite({}, '/node_modules/a/b.js')).toBe('outside');
    expect(underVite({ 'vite.config.js': 'export default { resolve: { alias: { "./part": "/b" } } };', 'app/part/a.js': '', 'b/a.js': '' }, './part/a.js')).toBe('b/a.js');
  });

  it('of the public folder the address of a file and no code', () => {
    expect(underVite({ 'public/t.js': '' }, '/t.js')).toBe('unfollowed');
    expect(underVite({ 'public/t.js': '' }, '/t.js?url')).toBe('public/t.js');
    expect(underVite({ 'public/x.svg': '' }, '/x.svg')).toBe('public/x.svg');
    expect(underVite({ 'public/x.svg': '', 'x.svg': '' }, '/x.svg')).toBe('x.svg');
    expect(underVite({ 'public/t.js': '' }, '/public/t.js')).toBe('public/t.js');
    expect(underVite({ 't.js': '' }, '/../t.js')).toBe('unfollowed');
    expect(underVite({}, '/no.js')).toBe('unfollowed');
    expect(underVite({ 'public/x.svg': '' }, '/x.svg/')).toBe('unfollowed');
    expect(underVite({ 'vite.config.js': 'export default { publicDir: "." };', 't.js': '' }, '/t.js')).toBe('t.js');
    expect(underVite({ 'vite.config.js': 'export default { resolve: { alias: { "/src": "/b" } } };', 'b/a.js': '', 'src/a.js': '' }, '/src/a')).toBe('b/a.js');
  });
});

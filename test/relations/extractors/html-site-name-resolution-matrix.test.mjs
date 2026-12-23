// The start of the site and `<base href>`: the catalogue cases (reference/relations/html/), and every form of `root` and `publicDir` that `html.md` lists. What Vite 8 and Chromium do with them was asked of both.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { extractorForLanguage, listedFileView, makeResolvePathToFile } from '@chrisdudek/runes/relations';
import { runCase } from '../reference-case-runner.mjs';
import { withParsedFiles } from '../../helpers/tree-sitter.mjs';

describe('HTML: the start of the site and <base href>', () => {
  it('html-base-after-use-does-not-reach-back-edge', () => runCase('html-base-after-use-does-not-reach-back-edge'));
  it('html-base-and-bundler-disagree-silence', () => runCase('html-base-and-bundler-disagree-silence'));
  it('html-base-external-silence', () => runCase('html-base-external-silence'));
  it('html-base-in-svg-does-not-count-edge', () => runCase('html-base-in-svg-does-not-count-edge'));
  it('html-base-in-template-does-not-count-edge', () => runCase('html-base-in-template-does-not-count-edge'));
  it('html-base-relative-href-edge', () => runCase('html-base-relative-href-edge'));
  it('html-base-root-silence', () => runCase('html-base-root-silence'));
  it('html-base-target-only-does-not-count-edge', () => runCase('html-base-target-only-does-not-count-edge'));
  it('html-inline-style-root-absolute-no-tool-silence', () => runCase('html-inline-style-root-absolute-no-tool-silence'));
  it('html-inline-style-under-base-silence', () => runCase('html-inline-style-under-base-silence'));
  it('html-root-absolute-computed-vite-root-silence', () => runCase('html-root-absolute-computed-vite-root-silence'));
  it('html-root-absolute-no-tool-silence', () => runCase('html-root-absolute-no-tool-silence'));
  it('html-root-absolute-page-outside-vite-root-silence', () => runCase('html-root-absolute-page-outside-vite-root-silence'));
  it('html-root-absolute-vite-public-dir-option-edge', () => runCase('html-root-absolute-vite-public-dir-option-edge'));
  it('html-root-absolute-vite-public-edge', () => runCase('html-root-absolute-vite-public-edge'));
  it('html-root-absolute-vite-public-wins-edge', () => runCase('html-root-absolute-vite-public-wins-edge'));
  it('html-root-absolute-vite-root-edge', () => runCase('html-root-absolute-vite-root-edge'));
  it('html-root-absolute-vite-root-from-dirname-edge', () => runCase('html-root-absolute-vite-root-from-dirname-edge'));
  it('html-root-absolute-vite-root-option-edge', () => runCase('html-root-absolute-vite-root-option-edge'));
  it('html-root-absolute-vite-without-configuration-edge', () => runCase('html-root-absolute-vite-without-configuration-edge'));
  it('html-second-base-ignored-edge', () => runCase('html-second-base-ignored-edge'));
  it('html-vite-alias-from-site-root-edge', () => runCase('html-vite-alias-from-site-root-edge'));
  it('html-vite-alias-pattern-takes-what-it-begins-edge', () => runCase('html-vite-alias-pattern-takes-what-it-begins-edge'));
  it('html-vite-alias-pattern-takes-what-it-holds-edge', () => runCase('html-vite-alias-pattern-takes-what-it-holds-edge'));
  it('html-vite-module-src-without-extension-edge', () => runCase('html-vite-module-src-without-extension-edge'));
  it('html-vite-public-page-stops-at-site-start-edge', () => runCase('html-vite-public-page-stops-at-site-start-edge'));
});

const ASSETS = ['x.png', 'public/x.png', 'static/x.png', 'web/x.png', 'web/public/x.png', 'web/static/x.png', 'sub/x.png'];

/** A repository of one page, the assets above and the given files, and what a resolver makes of an address in it. */
function repository(texts, page = 'index.html') {
  const all = { [page]: '', ...texts };
  let reads = [];
  const files = listedFileView([...new Set([...ASSETS, ...Object.keys(all)])], (file) => {
    reads.push(file);
    return all[file] ?? '';
  });
  const resolve = makeResolvePathToFile('/nowhere', undefined, undefined, { files });
  const answer = (specifier, callForm = 'page', from = page, language = 'html') =>
    resolve(specifier, from, language, false, undefined, callForm) ?? resolve.explainMiss(specifier, from, language, false, undefined, callForm);
  return { answer, reads: () => reads };
}

// The page lies in `web`, so it is one of the site whether `root` names that folder or not.
const vite = (configuration, address = '/x.png') => repository({ 'vite.config.ts': configuration }, 'web/index.html').answer(address);
const folders = (keys, head = '') => vite(`${head}export default { ${keys} };`);
const PATH = 'import path from "path";\n';
const URL_PATH = 'import { fileURLToPath } from "node:url";\n';

describe('HTML: what root and publicDir say', () => {
  it('reads each form of `root`', () => {
    for (const written of ['"web"', "'./web/'", '`web`']) expect(folders(`root: ${written}`)).toBe('web/public/x.png');
    for (const written of ['path.resolve(__dirname, "web")', 'path.join(__dirname, "web")', 'path.join(__dirname, ".", "web",)']) expect(folders(`root: ${written}`, PATH)).toBe('web/public/x.png');
    expect(folders('root: fileURLToPath(new URL("./web", import.meta.url))', URL_PATH)).toBe('web/public/x.png');
    expect(folders('root: __dirname')).toBe('public/x.png');
  });

  it('reads each form of `publicDir`: a plain string from the root, a path from the configuration', () => {
    expect(folders('publicDir: "static"')).toBe('static/x.png');
    expect(folders('root: "web", publicDir: "static"')).toBe('web/static/x.png');
    expect(folders('root: "web", publicDir: "../static"')).toBe('static/x.png');
    expect(folders('root: "web", publicDir: path.resolve(__dirname, "static")', PATH)).toBe('static/x.png');
    expect(folders('root: "web", publicDir: fileURLToPath(new URL("static", import.meta.url))', URL_PATH)).toBe('static/x.png');
    expect(folders('root: "web", publicDir: __dirname')).toBe('x.png');
    expect(folders('root: "web", publicDir: ""')).toBe('web/x.png');
  });

  it('follows nothing that is written another way', () => {
    const other = [
      ['root: "/web"'], ['root: ".." '], ['root: process.env.R'], ['root: dir', 'const dir = "web";\n'], ['root', 'const root = "web";\n'], ['publicDir: false'], ['publicDir: "/static"'],
      ['root: path.resolve("web")', PATH], ['root: path.resolve(__dirname)', PATH], ['root: resolve(__dirname, "web")', 'import { resolve } from "path";\n'],
      ['root: path.join(__dirname, "web")', `${PATH}const __dirname = path.dirname(fileURLToPath(import.meta.url));\n`], ['root: __dirname', 'const __dirname = "x";\n'],
      ['root: `${a}`'], ['...shared'], ['root: "web", ...shared'], ['root: "web", publicDir: "static", [key]: 1'],
    ];
    for (const [keys, head] of other) expect([keys, folders(keys, head)]).toEqual([keys, 'unfollowed']);
    for (const text of [
      'export default mergeConfig(shared, {});',
      'const config = { plugins: [] };\nconfig.root = "web";\nexport default config;',
      'export default defineConfig(({ mode }) => (mode ? { root: "web" } : {}));',
      'export default defineConfig(({ mode }) => { if (mode) return { root: "web" }; return {}; });',
      'export default {',
      'const config = {};\nconfig.root ??= "web";\nexport default config;',
      'const config = {};\nObject.assign(config, { publicDir: "static" });\nexport default config;',
      'export default { plugins: [{ name: "p", config() { return { root: "web" }; } }] };',
      'export default { plugins: [{ name: "p", config: () => ({ publicDir: "static" }) }] };',
      'const p = () => ({ name: "p", config: { order: "pre", handler() { return { root: "web" }; } } });\nexport default { plugins: [p()] };',
    ]) expect([text, vite(text)]).toEqual([text, 'unfollowed']);
  });

  it('reads a spread that both keys are written after, and objects that agree', () => {
    expect(folders('...shared, root: "web", publicDir: "static"')).toBe('web/static/x.png');
    expect(vite('export default defineConfig(({ mode }) => { if (mode) return { root: "web", base: "/a/" }; return { root: "web" }; });')).toBe('web/public/x.png');
  });

  it('takes no `root` of Vitest, of a plugin or of a build in the same file', () => {
    for (const text of [
      'export default { test: { root: "web" } };',
      'export default { plugins: [copy({ root: "web", publicDir: "static" })] };',
      'export default { plugins: [{ name: "p", configResolved(config) { this.root = config.root; } }] };',
      'async function other() { await build({ root: "web" }); }\nexport default { plugins: [] };',
      'Object.assign(process.env, { A: "1" });\nexport default { plugins: [{ name: "p", config(c) { const at = c.root; return { define: { at } }; } }] };',
    ]) expect([text, vite(text)]).toEqual([text, 'public/x.png']);
  });

  it('asks every configuration of a folder, the nearest folder first', () => {
    expect(repository({ 'vite.config.ts': 'export default {};', 'vite.config.js': 'export default { root: "web" };' }, 'web/index.html').answer('/x.png')).toBe('unfollowed');
    const nested = repository({ 'vite.config.js': 'export default { root: "sub" };', 'web/package.json': '{ "dependencies": { "vite": "8" } }' }, 'web/index.html');
    expect(nested.answer('/x.png')).toBe('web/public/x.png');
    for (const manifest of ['{ "peerDependencies": { "vite": "8" } }', '{ "scripts": { "vite": "x" } }', '{']) {
      expect([manifest, repository({ 'package.json': manifest }).answer('/x.png')]).toEqual([manifest, 'unfollowed']);
    }
  });

  it('follows no `..` above the start of the site, takes no folder, and leaves a missing package outside', () => {
    const { answer } = repository({ 'vite.config.js': 'export default {};', 'node_modules/p/a.js': '' });
    expect(answer('/../x.png')).toBe('unfollowed');
    expect(answer('/sub/../x.png')).toBe('public/x.png');
    expect(answer('/sub/')).toBe('unfollowed');
    expect(answer('/node_modules/x.js')).toBe('outside');
    expect(answer('/node_modules/p/a.js')).toBe('node_modules/p/a.js');
    expect(answer('/nowhere.png')).toBe('unfollowed');
  });

  it('takes for a page the folders Vite serves it from', () => {
    const at = (page, configuration, address = '/x.png', more = {}) => repository({ 'vite.config.js': configuration, ...more }, page).answer(address);
    const web = 'export default { root: "web" };';
    expect(at('web/index.html', web)).toBe('web/public/x.png');
    expect(at('other/index.html', web)).toBe('unfollowed');
    expect(at('web-old/index.html', web)).toBe('unfollowed');
    // A page of the public folder is copied as it stands, and so is what it names from the start of the site.
    const alone = { 'y.png': '', 'public/index.html': '' };
    expect(at('public/page.html', 'export default {};', '/x.png', alone)).toBe('public/x.png');
    expect(at('public/page.html', 'export default {};', '/y.png', alone)).toBe('unfollowed');
    expect(at('static/page.html', 'export default { root: "web", publicDir: "../static" };')).toBe('static/x.png');
    expect(at('public/page.html', 'export default { base: "/app/" };')).toBe('unfollowed');
    expect(at('web/index.html', 'export default { root: "web", publicDir: ".." };')).toBe('x.png');
    expect(at('web/index.html', 'export default { root: "web", publicDir: ".." };', '/y.png', { 'web/y.png': '' })).toBe('web/y.png');
  });

  it('adds no ending for a page Vite does not build', () => {
    const files = { 'main.ts': '', 'other/main.ts': '', 'public/main.ts': '' };
    const module = (page, address, root) => repository({ 'vite.config.js': `export default { ${root} };`, ...files }, page).answer(address, 'page-module');
    expect(module('index.html', './main', '')).toBe('main.ts');
    expect(module('public/page.html', '/main', '')).toBe('unfollowed');
    expect(module('public/page.html', './main', '')).toBe('unfollowed');
    expect(module('other/index.html', './main', 'root: "web"')).toBe('unfollowed');
  });

  it('finds a module without its ending as an `import` does, and no other script', () => {
    const { answer } = repository({ 'vite.config.js': 'export default { root: "web" };', 'web/src/main.ts': '', 'web/src/lib/index.ts': '' }, 'web/index.html');
    expect(answer('/src/main', 'page-module')).toBe('web/src/main.ts');
    expect(answer('src/main', 'page-module')).toBe('web/src/main.ts');
    expect(answer('./src/lib', 'page-module')).toBe('web/src/lib/index.ts');
    expect(answer('/src/main')).toBe('unfollowed');
    expect(repository({ 'src/main.ts': '' }).answer('src/main', 'page-module')).toBe('unfollowed');
  });

  it('gives no module where Vite may take another file than TypeScript', () => {
    const settings = [
      [{ 'gen/src/main.ts': '', 'tsconfig.json': '{ "compilerOptions": { "rootDirs": [".", "gen"] } }' }, '/src/main'],
      [{ 'src/main.ios.ts': '', 'tsconfig.json': '{ "compilerOptions": { "moduleSuffixes": [".ios", ""] } }' }, '/src/main'],
      [{ 'src/t.ts': '', 'src/package.json': '{ "types": "t.ts" }' }, '/src'],
    ];
    for (const [files, address] of settings) expect([files, repository({ 'vite.config.js': 'export default {};', ...files }).answer(address, 'page-module')]).toEqual([files, 'unfollowed']);
    for (const others of [['src/main.ts', 'src/main.js'], ['src/main.tsx', 'src/main.jsx'], ['src/main/index.ts', 'src/main/index.js'], ['src/main.d.ts']]) {
      const { answer } = repository({ 'vite.config.js': 'export default {};', ...Object.fromEntries(others.map((file) => [file, ''])) });
      expect([others, answer('/src/main', 'page-module')]).toEqual([others, 'unfollowed']);
    }
  });
});

describe('HTML: the aliases of Vite and the public folder', () => {
  const at = (alias, files, address, callForm = 'page-module', page = 'app/index.html') =>
    repository({ 'vite.config.js': `export default { resolve: { alias: ${alias} } };`, ...Object.fromEntries(files.map((file) => [file, ''])) }, page).answer(address, callForm);

  it('takes the file of an alias whose key starts with `/`, for an image only where the two agree', () => {
    const both = ['src/a.js', 'lib/a.js', 'src/x.png', 'lib/x.png'];
    expect(at('{ "/src": "/lib" }', both, '/src/a.js')).toBe('lib/a.js');
    expect(at('[{ find: "/src", replacement: "/lib" }]', both, '/src/a')).toBe('lib/a.js');
    expect(at('{ "/src": "/lib" }', both, '/src/x.png', 'page')).toEqual({ split: ['lib/x.png', 'src/x.png'] });
    expect(at('{ "/src": "/lib" }', ['lib/x.png'], '/src/x.png', 'page')).toBe('lib/x.png');
    expect(at('{ "/src": "/lib" }', ['src/x.png'], '/src/x.png', 'page')).toBe('unfollowed');
    expect(at('{ "/src": "/lib" }', ['srcx/a.js'], '/srcx/a.js')).toBe('srcx/a.js');
    expect(at('{ "/src": "/lib" }', both, '/src/a', 'page')).toBe('unfollowed');
    expect(at('{ "/src": "/lib" }', both, '/src/x.png/', 'page')).toBe('unfollowed');
    expect(at('{ "/src": "/src" }', both, '/src/x.png', 'page')).toBe('src/x.png');
    for (const address of ['/x.png/', '/sub/x.png/']) expect([address, at('{}', [], address, 'page')]).toEqual([address, 'unfollowed']);
    expect(at('{}', ['app/a.js'], './a', 'page')).toBe('unfollowed');
    expect(at('{}', ['app/a.js'], './no')).toBe('unfollowed');
    expect(at('{ "/src": "/lib" }', ['public/src/a.js', 'lib/a.js'], '/src/a.js')).toBe('public/src/a.js');
  });

  it('follows nothing from the start where such an alias cannot be read', () => {
    for (const alias of ['{ "/src": lib }', '{ "/src/": "/lib/" }', '[{ find: /^\\/src/, replacement: "/lib" }]']) expect([alias, at(alias, ['src/a.js'], '/src/a.js')]).toEqual([alias, 'unfollowed']);
    expect(at('[{ find: /^~/, replacement: "" }]', ['src/a.js'], '/src/a.js')).toBe('src/a.js');
    expect(at('{ "@": "/b" } }, server: { proxy: { "/api/": "x" }', ['src/a.js'], '/src/a.js')).toBe('src/a.js');
    expect(at('{} }, a: { b: x.alias', ['src/a.js'], '/src/a.js')).toBe('src/a.js');
  });

  it('follows an address without `./` only where the alias and the folder of the page agree', () => {
    expect(at('{ part: "/b" }', ['app/part/a.js', 'b/a.js'], 'part/a.js')).toBe('unfollowed');
    expect(at('{ part: "/b" }', ['app/part/a.js', 'b/a.js'], './part/a.js')).toBe('app/part/a.js');
    expect(at('{ part: lib }', ['app/part/a.js'], 'part/a.js')).toBe('unfollowed');
    expect(at('{ part: "/b" }', ['public/part/a.js', 'b/a.js'], 'part/a.js', 'page-module', 'public/q.html')).toBe('public/part/a.js');
    expect(at('{ src: "/src" }', ['src/a.js'], 'src/a.js', 'page-module', 'index.html')).toBe('src/a.js');
  });

  it('names both files for a `..` above the root of Vite, where its server stops and its build does not', () => {
    const above = (files) => repository({ 'vite.config.js': 'export default { root: "web" };', ...files }, 'web/index.html').answer('../y.png');
    expect(above({ 'y.png': '' })).toBe('y.png');
    expect(above({ 'y.png': '', 'web/y.png': '' })).toEqual({ split: ['web/y.png', 'y.png'] });
    expect(above({ 'y.png': '', 'web/public/y.png': '' })).toEqual({ split: ['web/public/y.png', 'y.png'] });
    expect(repository({ 'vite.config.js': 'export default { root: "web", publicDir: ".." };', 'y.png': '' }, 'web/index.html').answer('../y.png')).toBe('y.png');
    expect(above({ 'web/y.png': '' })).toBe('unfollowed');
    const from = (page) => repository({ 'vite.config.js': 'export default { root: "web" };', 'y.png': '', 'web/y.png': '' }, page);
    expect(from('web/a/index.html').answer('../../y.png')).toEqual({ split: ['web/y.png', 'y.png'] });
    expect(from('other/index.html').answer('../y.png')).toBe('y.png');
  });

  it('reads a page of the public folder as a browser does', () => {
    const copied = (address, callForm, language, more = {}) => repository({ 'vite.config.js': 'export default {};', 'public/t.js': '', 't.js': '', ...more }, 'public/p/q.html').answer(address, callForm, 'public/p/q.html', language);
    expect(copied('../../x.png')).toBe('public/x.png');
    expect(copied('../../../x.png')).toBe('public/x.png');
    expect(copied('../../x.png', 'url', 'css')).toBe('public/x.png');
    expect(copied('../../x.png', 'url', 'css', { 'public/p/q.html': '<base href="a/">' })).toBe('unfollowed');
    expect(copied('../../t.js', undefined, 'javascript')).toBe('public/t.js');
    expect(copied('../../t.js', 'new-url', 'javascript')).toBe('public/t.js');
    expect(copied('/t.js', undefined, 'javascript')).toBe('public/t.js');
    expect(copied('../../t', undefined, 'javascript')).toBe('unfollowed');
    expect(copied('m', undefined, 'javascript', { 'public/p/q.html': '<script type="importmap">{"imports":{"m":"/t.js"}}</script>' })).toBe('public/t.js');
    expect(copied('../../x.png', 'page', 'html', { 'vite.config.js': 'export default { base: "/a/" };' })).toBe('unfollowed');
  });
});

describe('HTML: after <base href>', () => {
  const based = (base, address = 'x.png', more = {}) => repository({ 'r/index.html': `<base href="${base}">`, ...more }, 'r/index.html').answer(address, 'page-base');
  const sub = { 'r/sub/x.png': '' };

  it('counts from the folder the base names', () => {
    expect(based('sub/', 'x.png', sub)).toBe('r/sub/x.png');
    expect(based('sub/page.html?a/b#c', 'x.png', sub)).toBe('r/sub/x.png');
    expect(based('../', 'x.png')).toBe('x.png');
    expect(based('..', 'x.png')).toBe('x.png');
    expect(based('sub', 'x.png', sub)).toBe('unfollowed');
    expect(based('', 'x.png', { 'r/x.png': '' })).toBe('r/x.png');
    expect(based('?q', 'x.png', { 'r/x.png': '' })).toBe('r/x.png');
    expect(based('../../', 'x.png')).toBe('outside');
  });

  it('follows no base with a sign or a character reference, and none of another host', () => {
    // The files a base taken as written would lead to: one beside the page, and one in `sub`.
    for (const base of ['{{ url }}', '<%= url %>', '${url}', '[[url]]', '@url', '%PUBLIC_URL%', 'a&amp;b']) {
      for (const written of base === '@url' ? [base] : [base, `sub/${base}`]) expect([written, based(written, 'x.png', written === base ? { 'r/x.png': '' } : sub)]).toEqual([written, 'unfollowed']);
    }
    for (const base of ['https://a.b/c/', '//a.b/', 'C:/x/']) expect([base, based(base, 'x.png', sub)]).toEqual([base, 'outside']);
  });

  it('gives no file when the folder of the page holds another one', () => {
    expect(based('sub/', 'x.png', { ...sub, 'r/x.png': '' })).toEqual({ split: ['r/sub/x.png', 'r/x.png'] });
    expect(based('nowhere/', 'x.png', { 'r/x.png': '' })).toBe('unfollowed');
    expect(based('/', 'x.png', { 'r/x.png': '' })).toBe('unfollowed');
    expect(based('/', 'x.png', { 'r/x.png': '', 'vite.config.js': 'export default {};' })).toEqual({ split: ['public/x.png', 'r/x.png'] });
    expect(based('/', 'x.png', { 'r/x.png': '', 'r/vite.config.js': 'export default {};' })).toBe('r/x.png');
  });

  it('follows no base from `/` where Vite writes a `base` of its own', () => {
    const under = (configuration, address = 'x.png') => repository({ 'vite.config.js': configuration, 'r/index.html': '<base href="/sub/">', 'public/sub/x.png': '' }, 'r/index.html').answer(address, 'page-base');
    for (const base of ['"/"', '"./"', '""']) expect([base, under(`export default { base: ${base} };`)]).toEqual([base, 'public/sub/x.png']);
    for (const text of ['export default { base: "/sub/" };', 'export default { base: process.env.B || "/" };', 'const base = "/a/";\nexport default { base };', 'const c = {};\nc.base = "/a/";\nexport default c;']) expect([text, under(text)]).toEqual([text, 'unfollowed']);
    expect(under('export default { base: "/sub/" };', '/x.png')).toBe('public/x.png');
  });

  it('takes a base that only a comment or the braces of a template hold for none', () => {
    for (const page of ['<!-- <base href="sub/"> -->', '{# <base href="sub/"> #}', '{% comment %}<base href="sub/">{% endcomment %}', '<noscript><base href="sub/"></noscript>']) {
      expect([page, repository({ 'r/index.html': page, ...sub }, 'r/index.html').answer('x.png', 'page-base')]).toEqual([page, 'unfollowed']);
    }
  });

  it('keeps the styles of the page, and leaves an outside address outside', () => {
    const { answer } = repository({ 'r/index.html': '<base href="sub/">', 'r/a.css': '' }, 'r/index.html');
    expect(answer('a.css', 'style-import', 'r/index.html', 'css')).toBe('unfollowed');
    expect(answer('https://a.b/x.png', 'url', 'r/index.html', 'css')).toBe('outside');
    expect(answer('a.css', 'style-import', 'r/b.css', 'css')).toBe('r/a.css');
    const absolute = repository({ 'vite.config.js': 'export default {};' });
    expect(absolute.answer('/x.png', 'url', 'index.html', 'css')).toBe('public/x.png');
  });

  it('reads a page and a configuration once, however many addresses there are', () => {
    const made = repository({ 'vite.config.js': 'export default {};', 'r/index.html': '<base href="/">' }, 'r/index.html');
    for (let i = 0; i < 100; i++) for (const address of ['x.png', '/x.png', `/${i}.png`]) made.answer(address, 'page-base');
    expect(made.reads().filter((file) => file === 'r/index.html')).toEqual(['r/index.html']);
    expect(made.reads().filter((file) => file === 'vite.config.js')).toEqual(['vite.config.js']);
  });
});

describe('HTML: which <base> the uses of a page follow', () => {
  const formsOf = (page) => withParsedFiles([{ path: 'index.html', language: 'html', code: page }], ([file]) => extractorForLanguage('html').uses(file).map((use) => `${use.candidates[0].specifier} ${use.candidates[0].callForm}`));

  it('counts none without an `href`, and none in a comment or the braces of a template', async () => {
    for (const none of ['<base target="_blank">', '<!-- <base href="sub/"> -->', '{# <base href="sub/"> #}', '{% comment %}<base href="sub/">{% endcomment %}']) expect([none, await formsOf(`${none}<img src=x.png>`)]).toEqual([none, ['x.png page']]);
  });

  it('answers an address with a sign as computed all the same', async () => {
    expect(await formsOf('<base href="sub/"><img src="{{ a }}.png"><img src=x.png>')).toEqual(['{{ a }}.png computed', 'x.png page-base']);
  });

  it('keeps an <svg> open after </head>, and closes a <template> through what holds HTML in it', async () => {
    expect(await formsOf('<head><svg></head><script src=s.js></script><image href=x.png />')).toEqual(['x.png page']);
    expect(await formsOf('<template><svg><foreignObject><p></template><script src=s.js></script><base href="sub/"><img src=x.png>')).toEqual(['s.js page', 'x.png page-base']);
  });
});

describe('HTML: an end tag from inside a <template> or a <noscript>', () => {
  it('closes nothing around it, and the element\'s own closes whatever stands open', async () => {
    for (const hidden of ['template', 'noscript']) {
      const page = `<div><${hidden}></div><svg></${hidden}><script src=x.js></script><base href="sub/"><img src=x.png>`;
      const uses = await withParsedFiles([{ path: 'index.html', language: 'html', code: page }], ([file]) => extractorForLanguage('html').uses(file));
      expect(uses.map((use) => use.candidates[0].specifier)).toEqual(['x.js', 'x.png']);
      expect(uses[1].candidates[0].callForm).toBe('page-base');
    }
  });
});

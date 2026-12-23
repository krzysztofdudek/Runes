import { describe, it, expect } from '../../helpers/expect.mjs';
import { listedFileView } from '@chrisdudek/runes/relations';
import { makeStyleProject } from '../../../dist/relations/extractors/style-project.mjs';
import { viteMovesRoot } from '../../../dist/relations/extractors/bundler-alias.mjs';
import { makeTsResolveDeps } from '../../../dist/relations/extractors/typescript-resolve.mjs';

const project = (files, texts = {}) => {
  const view = listedFileView([...files, ...Object.keys(texts)], (file) => texts[file] ?? '');
  return makeStyleProject(view, makeTsResolveDeps(view));
};

describe('the folder a relative address is read from', () => {
  const own = (fromFile, language, callForm = 'url') => project([fromFile]).readFromOwnFolder({ fromFile, language, callForm });

  it('is that of a file compiled by itself', () => {
    expect(own('a/_b.css', 'css')).toBe(true);
    expect(own('a/b.scss', 'scss')).toBe(true);
    expect(own('_a/b.scss', 'scss')).toBe(true);
    expect(own('a/_Card.vue', 'scss')).toBe(true);
  });
  it('is that of a partial only for a url() that every tool of the nearest configured folder moves back', () => {
    const of = (configs, callForm = 'url', texts = {}, fromFile = 'p/s/_a.scss') => project([fromFile, ...configs], texts).readFromOwnFolder({ fromFile, language: 'scss', callForm });
    expect(of(['vite.config.ts'])).toBe(true);
    expect(of(['p/next.config.mjs'])).toBe(true);
    expect(of(['angular.json'])).toBe(true);
    expect(of(['vite.config.ts', 'angular.json'])).toBe(true);
    expect(of(['webpack.config.js'])).toBe(false);
    expect(of(['vite.config.ts', 'webpack.config.js'])).toBe(false);
    expect(of(['vite.config.ts', 'p/webpack.config.js'])).toBe(false);
    expect(of(['webpack.config.js', 'p/vite.config.ts'])).toBe(true);
    expect(of(['next.config.cjs'])).toBe(false);
    for (const form of ['url-string', 'style-import', 'style-from', 'style-tool']) expect(of(['vite.config.ts'], form)).toBe(false);
  });
  const builder = (name) => ({ 'angular.json': JSON.stringify({ projects: { x: { projectType: 'application', architect: { build: { builder: name, options: { browser: 'src/main.ts' } } } } } }) });
  it('differs by the form of the address and by the tool', () => {
    const forms = (texts, fromFile) => ['url', 'url-nested', 'url-value', 'url-value-nested', 'style-import-css'].filter((callForm) => project([fromFile], texts).readFromOwnFolder({ fromFile, language: 'scss', callForm }));
    const TOOLS = [
      [{ 'vite.config.ts': '' }, ['url', 'url-nested', 'url-value', 'url-value-nested', 'style-import-css']],
      [{ 'next.config.mjs': '' }, ['url', 'url-nested']],
      [builder('@angular/build:application'), ['url', 'url-value']],
      [builder('@angular-devkit/build-angular:browser-esbuild'), ['url', 'url-value']],
      [builder('@angular-devkit/build-angular:browser'), ['url', 'url-nested']],
      [{ 'webpack.config.js': '' }, []],
      [{ 'vite.config.ts': '', ...builder('@angular/build:application') }, ['url', 'url-value']],
      [{ 'vite.config.ts': '', 'next.config.mjs': '' }, ['url', 'url-nested']],
    ];
    for (const [texts, expected] of TOOLS) expect([Object.keys(texts), forms(texts, 's/_a.scss')]).toEqual([Object.keys(texts), expected]);
  });
  it('is not known for a value Sass maps to another file, in a sheet of its own too', () => {
    const of = (texts, callForm) => project(['s/a.scss'], texts).readFromOwnFolder({ fromFile: 's/a.scss', language: 'scss', callForm });
    for (const texts of [{ 'next.config.mjs': '' }, builder('@angular-devkit/build-angular:browser'), { 'webpack.config.js': "use: ['resolve-url-loader']" }]) {
      for (const form of ['url-value', 'url-value-nested']) expect(of(texts, form)).toBe(false);
      for (const form of ['url', 'url-nested', 'url-string', 'style-import-css']) expect(of(texts, form)).toBe(true);
    }
    for (const texts of [{}, { 'webpack.config.js': '' }, { 'vite.config.ts': '' }, builder('@angular/build:application')]) expect(of(texts, 'url-value')).toBe(true);
  });
  it('is not that of a partial on a load path of Vite', () => {
    const on = (paths) => project(['p/s/_a.scss', 'vite.config.ts'], { 'vite.config.ts': vite(`css: { preprocessorOptions: { scss: { loadPaths: ${paths} } } }`) }).readFromOwnFolder({ fromFile: 'p/s/_a.scss', language: 'scss', callForm: 'url' });
    expect(on('["./p"]')).toBe(false);
    expect(on('["."]')).toBe(false);
    expect(on('dirs')).toBe(false);
    expect(on('["./p/s2"]')).toBe(true);
  });
  it('is not known for a Sass partial without such a tool', () => {
    for (const form of ['url', 'url-string', 'style-import', 'style-from']) {
      expect(own('a/_b.scss', 'scss', form)).toBe(false);
      expect(own('_b.scss', 'scss', form)).toBe(false);
    }
  });
});

const vite = (body) => `import path from 'node:path';\nexport default { ${body} };`;
const aliasTo = (key, folder) => vite(`resolve: { alias: { '${key}': path.resolve(__dirname, '${folder}') } }`);

describe('the settings of the build tools', () => {
  it('are those of the nearest folder with a Vite or webpack configuration', () => {
    const made = project([], { 'vite.config.ts': aliasTo('@', 'src'), 'p/webpack.config.js': 'module.exports = {};', 'p/babel.config.json': '{}', 'p/q/babel.config.json': '{}' });
    expect(made.settingsFor('p/q/a.css').bundler).toEqual({ dir: 'p', tools: ['webpack'], movesRoot: false });
    expect(made.settingsFor('p/q/a.css').alias('@/a.css')).toBe(undefined);
    expect(made.settingsFor('a.css').alias('@/a.css')).toEqual({ kind: 'path', path: 'src/a.css' });
    expect(project(['a.css']).settingsFor('a.css').bundler).toBe(undefined);
  });
  it('take no alias of Babel', () => {
    const made = project([], { '.babelrc': '{"plugins":[["module-resolver",{"alias":{"x":"./src"}}]]}' });
    expect(made.settingsFor('a.css').alias('x/a.css')).toBe(undefined);
  });
  it('are unknown for an alias that cannot be read, and where two tools disagree', () => {
    expect(project([], { 'vite.config.ts': 'export default make();' }).settingsFor('a.css').alias('x')).toEqual({ kind: 'unknown' });
    const both = project([], { 'vite.config.ts': aliasTo('x', 'a'), 'webpack.config.js': "module.exports = { resolve: { alias: { x: 'y' } } };" });
    expect(both.settingsFor('a.css').alias('x')).toEqual({ kind: 'unknown' });
  });
  it('take the paths of a tsconfig only where neither tool has a configuration', () => {
    const tsconfig = JSON.stringify({ compilerOptions: { paths: { '@a/*': ['./x/*', './y/*'], '*': ['./types/*'] } } });
    const texts = { 'tsconfig.json': tsconfig, 'y/a.css': '' };
    const settings = project([], texts).settingsFor('m.css');
    expect(settings.alias('@a/a.css')).toEqual({ kind: 'path', path: 'y/a.css' });
    expect(settings.alias('@a/none.css')).toEqual({ kind: 'path', path: 'x/none.css' });
    // The catch-all takes only what is there.
    expect(settings.alias('bootstrap/a.css')).toBe(undefined);
    expect(project([], { ...texts, 'x/a.css': '' }).settingsFor('m.css').alias('@a/a.css')).toEqual({ kind: 'path', path: 'x/a.css' });
    expect(settings.alias('@a/a')).toEqual({ kind: 'path', path: 'y/a' });
    expect(project([], { ...texts, 'webpack.config.js': 'module.exports = {};' }).settingsFor('m.css').alias('@a/a.css')).toBe(undefined);
  });
  it('say whether postcss-import is given a path', () => {
    const given = (name, text) => project([], { [name]: text }).settingsFor('s/m.css').postcssPaths;
    expect(given('postcss.config.js', "module.exports = { plugins: [require('postcss-import')({ path: ['a'] })] };")).toBe(true);
    expect(given('postcss.config.mjs', "export default { plugins: { 'postcss-import': { resolve } } };")).toBe(true);
    expect(given('.postcssrc.yml', 'plugins:\n  postcss-import:\n    path: a\n')).toBe(true);
    expect(given('package.json', '{"postcss":{"plugins":{"postcss-import":{"path":["a"]}}}}')).toBe(true);
    expect(given('postcss.config.js', "module.exports = { plugins: ['postcss-import'] };")).toBe(false);
    expect(given('postcss.config.js', "module.exports = { plugins: { 'postcss-url': { resolve: true } } };")).toBe(false);
  });
});

describe('a Vite configuration that moves the start of /', () => {
  it('sets root or publicDir, in any of the forms that set them', () => {
    for (const text of ["export default { root: 'src' };", "export default { 'publicDir': false };", 'export default { publicDir };', 'config.root = here;', 'export default {']) {
      expect(viteMovesRoot(text)).toBe(true);
    }
  });
  it('is not one that only says the word', () => {
    for (const text of ['export default {};', "const a = 'root'; // publicDir: 1", "export default { base: path.parse(x).root };"]) {
      expect(viteMovesRoot(text)).toBe(false);
    }
  });
  it('is read in a text of a hundred thousand keys', () => {
    expect(viteMovesRoot(`export default { ${'a: 1, '.repeat(100_000)}root: 'x' };`)).toBe(true);
  });
});

describe('the folders Sass searches', () => {
  const paths = (files, texts, from = 'app/m.scss') => project(files, texts).settingsFor(from).loadPaths;
  const vitePaths = (list, more = '') => `import path from 'node:path';\nimport { fileURLToPath } from 'node:url';\n${more}export default { css: { preprocessorOptions: { scss: { loadPaths: ${list} } } } };`;

  it('are those a Vite configuration writes out, from its folder', () => {
    const list = `['./a', 'b', path.resolve(__dirname, 'c'), path.join(__dirname, 'd'), fileURLToPath(new URL('./e', import.meta.url))]`;
    expect(paths([], { 'w/vite.config.ts': vitePaths(list) }, 'w/m.scss')).toEqual([['w/a', 'w/b', 'w/c', 'w/d', 'w/e']]);
    expect(paths([], { 'vite.config.ts': vitePaths('dirs', "const dirs = ['x'];\n") })).toEqual([['x']]);
  });
  it('are unknown where the list is not written out', () => {
    for (const list of ['make()', "['a', dir]", "['/usr/x']", "['../x']", "['a', ...more]"]) expect(paths([], { 'vite.config.ts': vitePaths(list) })).toEqual(['unknown']);
    for (const text of ['export default { css: shared({ loadPaths: [] }) };', 'const scss = { loadPaths: ["a"] };\nexport default { css: { preprocessorOptions: { scss } } };']) {
      expect(paths([], { 'vite.config.ts': text })).toEqual(['unknown']);
    }
  });
  it('are unknown where something else may add to the list or go before it', () => {
    for (const more of ["dirs.unshift('b');\n", 'fill(dirs);\n', 'dirs = more;\n']) expect(paths([], { 'vite.config.ts': vitePaths('dirs', `let dirs = ['a'];\n${more}`) })).toEqual(['unknown']);
    expect(paths([], { 'vite.config.ts': vitePaths('dirs', "const dirs = ['a'].concat(more);\n") })).toEqual(['unknown']);
    expect(paths([], { 'vite.config.ts': vitePaths('dirs.reverse()', "const dirs = ['a', 'b'];\n") })).toEqual(['unknown']);
    for (const importer of ['importers: [mine]', 'importers', 'importer: mine']) {
      expect(paths([], { 'vite.config.ts': `export default { css: { preprocessorOptions: { scss: { loadPaths: ['a'], ${importer} } } } };` })).toEqual(['unknown']);
    }
  });
  it('are read from a configuration that is asked for its text once', () => {
    const asked = [];
    const view = listedFileView(['vite.config.ts'], (file) => (asked.push(file), vitePaths("['a']")));
    const made = makeStyleProject(view, makeTsResolveDeps(view));
    for (const from of ['a.scss', 'b/c.scss', 'b/d/e.scss']) expect([made.settingsFor(from).loadPaths, made.settingsFor(from).bundler.dir]).toEqual([[['a']], '']);
    expect(asked).toEqual(['vite.config.ts']);
  });
  it('are those of the project of angular.json that holds the sheet, the longest root first', () => {
    const options = (dir) => ({ build: { options: { stylePreprocessorOptions: { includePaths: [dir] } } } });
    const text = `// a comment\n${JSON.stringify({ projects: { a: { root: '', architect: options('all') }, b: { root: 'libs/b', targets: options('libs/b/styles') } } }).replace(/}$/, ',}')}`;
    expect(paths([], { 'angular.json': text }, 'app/m.scss')).toEqual([['all']]);
    expect(paths([], { 'angular.json': text }, 'libs/b/src/m.scss')).toEqual([['libs/b/styles']]);
  });
  it('are those of Rails beside a Gemfile', () => {
    expect(paths(['r/Gemfile', 'r/app/assets/stylesheets/x.scss'], {}, 'r/app/assets/stylesheets/p/m.scss')).toEqual([['r/app/assets/stylesheets']]);
    expect(paths(['r/app/assets/stylesheets/x.scss'], {}, 'r/m.scss')).toEqual([]);
  });
  it('come from the nearest folder that sets any', () => {
    expect(paths([], { 'vite.config.ts': vitePaths("['top']"), 'p/vite.config.ts': 'export default {};' }, 'p/m.scss')).toEqual([['top']]);
    expect(paths([], { 'vite.config.ts': vitePaths("['top']"), 'p/vite.config.ts': vitePaths("['own']") }, 'p/m.scss')).toEqual([['p/own']]);
  });
  it('say so once when angular.json does not parse', () => {
    const view = listedFileView(['angular.json'], () => '{ nope');
    const said = [];
    const made = makeStyleProject(view, makeTsResolveDeps(view), (code, file) => said.push([code, file]));
    expect(made.settingsFor('a.scss').loadPaths).toEqual(['unknown']);
    made.settingsFor('b.scss').loadPaths;
    expect(said).toEqual([['config-unreadable', 'angular.json']]);
  });
  it('are read from a long configuration', () => {
    const long = Array.from({ length: 20000 }, (_, i) => `'d${i}'`).join(', ');
    expect(paths([], { 'vite.config.ts': vitePaths(`[${long}]`) })[0].length).toBe(20000);
  });
});

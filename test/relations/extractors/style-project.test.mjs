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
  it('is not known for a Sass partial', () => {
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

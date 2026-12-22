// A specifier with a URL scheme and the address of `new URL(…, import.meta.url)`: what each use comes to.
import { pathToFileURL, fileURLToPath } from 'node:url';
import { describe, it, expect } from '../../helpers/expect.mjs';
import { makeResolver, makeResolvePathToFile, listedFileView, SymbolTable } from '@chrisdudek/runes/relations';
import { runExtractor } from '../../helpers/tree-sitter.mjs';
import { typescriptExtractor } from '../../helpers/internal/relations.mjs';

const usesOf = async (code) => (await runExtractor(typescriptExtractor, 'typescript', '.ts', code)).uses.map((u) => u.candidates[0]);
const resolverOf = (files) => {
  const contents = new Map(Object.entries(files));
  const resolvePathToFile = makeResolvePathToFile('/nonexistent', undefined, undefined, { files: listedFileView(contents.keys(), (p) => contents.get(p)) });
  return makeResolver({ ownerIndex: { ownerOf: (f) => f }, symbolTable: new SymbolTable(), resolvePathToFile });
};
const answer = (r, specifier, callForm, from = 'src/a/use.ts') => {
  const use = r.classifyUse([{ kind: 'path', specifier, callForm }], from, 'typescript');
  return use.kind === 'resolved' ? use.resolvedFile : (use.reason ?? 'nothing');
};

describe('a specifier with a URL scheme', () => {
  const schemes = ['node:fs', 'bun:test', 'npm:zod@3', 'jsr:@std/path', 'https://x.dev/u.js?v=1', 'data:text/javascript,export%20default%201', 'virtual:icons', 'foo:bar'];

  it('gives a use with the whole name as written, in every import form', async () => {
    const code = schemes.map((s, i) => `import a${i} from '${s}';`).join('\n');
    expect((await usesOf(code)).map((h) => h.specifier)).toEqual(schemes);
    const forms = await usesOf("export * from 'node:fs';\nrequire('node:fs');\nimport('node:fs');\nimport f = require('node:fs');\nvi.mock('node:fs');");
    expect(forms.map((h) => h.specifier)).toEqual(['node:fs', 'node:fs', 'node:fs', 'node:fs', 'node:fs']);
  });

  it('leaves the repository, whatever its baseUrl, catch-all paths and unreadable bundler config say', () => {
    const r = resolverOf({
      'tsconfig.json': '{ "compilerOptions": { "baseUrl": ".", "paths": { "*": ["./types/*"] } } }',
      'vite.config.ts': 'export default { resolve: { alias: makeAliases() } };',
      'types/node:fs.ts': '',
      'node:fs.ts': '',
      'src/a/use.ts': '',
    });
    for (const specifier of ['node:fs', 'NODE:fs', 'bun:test', 'npm:zod', 'jsr:@std/path', 'https://x.dev/u.js', 'data:,x']) expect(answer(r, specifier)).toBe('outside');
    expect(answer(r, 'virtual:icons')).toBe('unfollowed');
    expect(answer(resolverOf({ 'src/a/use.ts': '' }), 'virtual:icons')).toBe('outside');
  });

  it('is what a configuration or a declaration of the repository makes it, where the scheme is none a runtime reads', () => {
    const r = resolverOf({
      'package.json': '{ "name": "app" }',
      'vite.config.ts': "import path from 'node:path';\nexport default { resolve: { alias: { 'virtual:icons': path.resolve(__dirname, 'src/icons.ts'), '@:x': '/src/x.ts', 'node:fs': '/src/x.ts' } } };",
      'src/icons.ts': '',
      'src/x.ts': '',
      'src/env.d.ts': "declare module 'virtual:pwa' { export const a: number; }\ndeclare module 'gen:*';\ndeclare module 'node:sqlite';\n",
      'src/a/use.ts': '',
    });
    expect(answer(r, 'virtual:icons')).toBe('src/icons.ts');
    expect(answer(r, '@:x')).toBe('src/x.ts');
    expect(answer(r, 'node:fs')).toBe('outside');
    expect(answer(r, 'virtual:pwa')).toBe('unfollowed');
    expect(answer(r, 'gen:routes')).toBe('unfollowed');
    expect(answer(r, 'virtual:other')).toBe('outside');
    expect(answer(r, 'node:sqlite')).toBe('outside');
  });

  it('is not a Windows drive', () => {
    const r = resolverOf({ 'src/a/use.ts': '' });
    expect(answer(r, 'C:/lib/x.js')).toBe('unfollowed');
    expect(answer(r, 'c:\\lib\\x.js')).toBe('unfollowed');
  });
});

describe('new URL(…, import.meta.url)', () => {
  it('carries the call form new-url, a bare name made relative, and reads none from an address it cannot read whole or that names the file itself', async () => {
    const code = ['pkg', './a.js?raw#x', '?q', '#h', '', 'https://x.dev/', '//host/x', './a\\u0041.js', '  b.js '].map((a) => `new URL('${a}', import.meta.url);`).join('\n');
    expect(await usesOf(`${code}\nnew Worker(new URL('./w.js', import.meta.url));`)).toEqual(
      ['./pkg', './a.js?raw#x', './b.js', './w.js'].map((specifier) => ({ kind: 'path', specifier, callForm: 'new-url' })),
    );
  });

  const files = {
    'package.json': '{ "name": "app", "imports": { "#x": "./src/a/x.js" }, "dependencies": { "pkg": "1" } }',
    'tsconfig.json': '{ "compilerOptions": { "baseUrl": "src", "paths": { "@/*": ["./src/*"] } } }',
    'src/a/use.ts': '',
    'src/a/x.js': '',
    'src/a/x.ts': '',
    'src/a/y.ts': '',
    'src/a/pkg': '',
    'src/a/my file.txt': '',
    'src/a/100%.txt': '',
    'src/a/q#.txt': '',
    'src/a/sub/index.ts': '',
    'src/b/w.js': '',
    'x.js': '',
    'src/# d?/use.ts': '',
    'src/# d?/n.js': '',
  };
  // [address, the file a URL names from the file's folder, or what stands in its place]
  const cases = [
    ['./x.js', 'src/a/x.js'], ['./x.js?v=1#top', 'src/a/x.js'], ['./pkg', 'src/a/pkg'], ['./my%20file.txt', 'src/a/my file.txt'], ['./my file.txt', 'src/a/my file.txt'],
    ['./100%25.txt', 'src/a/100%.txt'], ['./q%23.txt', 'src/a/q#.txt'], ['../b/w.js', 'src/b/w.js'], ['../b/./w.js', 'src/b/w.js'], ['%2e%2e/b/w.js', 'src/b/w.js'], ['../../x.js', 'x.js'],
    ['./y', 'unfollowed'], ['./sub', 'nothing'], ['./sub/', 'nothing'], ['.', 'nothing'], ['..', 'nothing'], ['../..', 'nothing'],
    ['./x.js/', 'unfollowed'], ['./gone/', 'unfollowed'], ['../../../x.js', 'unfollowed'], ['/src/a/x.js', 'unfollowed'], ['./sub%2findex.ts', 'unfollowed'], ['./%zz', 'unfollowed'],
    ['./@/a/x.js', 'unfollowed'], ['./#x', 'nothing'],
  ];

  it('binds the exact file the address names, and nothing by an ending, an index file, an alias or a package', () => {
    const r = resolverOf(files);
    expect(cases.map(([address]) => [address, answer(r, address, 'new-url')])).toEqual(cases);
    expect(answer(r, './n.js', 'new-url', 'src/# d?/use.ts')).toBe('src/# d?/n.js');
  });

  it('names the file Node names', () => {
    const root = pathToFileURL('/repo/').href;
    const base = new URL('src/a/use.ts', root);
    for (const [address, expected] of cases.filter(([, e]) => e.includes('/') || e === 'x.js')) {
      const url = new URL(address, base);
      url.search = '';
      url.hash = '';
      expect(fileURLToPath(url)).toBe(`/repo/${expected}`);
    }
  });
});

// The public functions that a caller may hand no `files`: each reads the disk under the project root by default, and with a listed view reads that view alone.
import { describe, it, expect, beforeEach, afterEach } from '../helpers/expect.mjs';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildCsharpProjectScopes, buildCsharpReachability, listedFileView, makeResolvePathToFile } from '@chrisdudek/runes/relations';

const FILES = {
  'tsconfig.json': '{ "compilerOptions": { "paths": { "@x/*": ["./src/*"] } } }',
  'src/b.ts': 'export const b = 1;\n',
  'app/use.ts': "import { b } from '@x/b';\n",
  'lib/Lib.csproj': '<Project Sdk="Microsoft.NET.Sdk"></Project>',
  'lib/L.cs': 'class L {}\n',
  'api/Api.csproj': '<Project Sdk="Microsoft.NET.Sdk"><ItemGroup><ProjectReference Include="../lib/Lib.csproj" /><Using Include="App.Lib" /></ItemGroup></Project>',
  'api/A.cs': 'class A {}\n',
};
const CSHARP = ['api/A.cs', 'lib/L.cs'];

describe('the public functions, on disk and through a listed view', () => {
  let root;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'runes-disk-default-'));
    for (const [rel, text] of Object.entries(FILES)) {
      mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      writeFileSync(path.join(root, rel), text);
    }
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const view = (without) => listedFileView(Object.keys(FILES).filter((rel) => rel !== without), (rel) => readFileSync(path.join(root, rel), 'utf8'));
  const facts = () => CSHARP.map((p) => ({ path: p, globalPrefixes: [], globalAliases: [] }));

  it('makeResolvePathToFile reads the settings and the target', () => {
    const resolve = (options) => makeResolvePathToFile(root, undefined, undefined, options)('@x/b', 'app/use.ts', 'typescript');
    expect(resolve()).toBe('src/b.ts');
    expect(resolve({ files: view() })).toBe('src/b.ts');
    expect(resolve({ files: view('tsconfig.json') })).toBe(undefined);
    expect(resolve({ files: view('src/b.ts') })).toBe(undefined);
  });

  it('buildCsharpProjectScopes reads the project files', () => {
    const usings = (options) => buildCsharpProjectScopes(root, facts(), options).get('api/A.cs').usings;
    expect(usings()).toEqual(['App.Lib']);
    expect(usings({ files: view() })).toEqual(['App.Lib']);
    expect(usings({ files: view('api/Api.csproj') })).toEqual([]);
  });

  it('buildCsharpReachability reads the project files', () => {
    const reach = (options) => buildCsharpReachability(root, CSHARP, options)('api/A.cs', 'lib/L.cs');
    expect(reach()).toBe('reachable');
    expect(reach({ files: view() })).toBe('reachable');
    expect(reach({ files: view('api/Api.csproj') })).toBe('unknown');
  });
});

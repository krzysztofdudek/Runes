// Moved from Yggdrasil source/cli/tests/unit/relations/resolver.test.ts (vitest) to node:test; the assertions are unchanged.
import { describe, it, expect } from '../helpers/expect.mjs';
import { makeResolver, makeResolvePathToFile, listedFileView } from '@chrisdudek/runes/relations';
import { SymbolTable } from '@chrisdudek/runes/relations';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { shellUses } from '../helpers/shell-uses.mjs';

const owner = { ownerOf: (f) => (f === 'src/b.cs' ? 'b' : undefined) };

describe('resolver', () => {
  it('resolves a unique same-language symbol to a mapped owner', () => {
    const st = new SymbolTable(); st.declare('csharp', 'Foo.Bar', 'src/b.cs');
    const r = makeResolver({ ownerIndex: owner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.resolve({ kind: 'symbol', symbolKey: 'Foo.Bar' }, 'src/a.cs', 'csharp')).toEqual({ owner: 'b', resolvedFile: 'src/b.cs' });
  });
  it('SILENCES a symbol whose only same-name decl is in ANOTHER language', () => {
    // owner.ownerOf maps src/b.cs → 'b'; but the decl is keyed under 'cpp', the use is 'ruby'.
    const st = new SymbolTable(); st.declare('cpp', 'Connection', 'src/b.cs');
    const r = makeResolver({ ownerIndex: owner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.resolve({ kind: 'symbol', symbolKey: 'Connection' }, 'src/a.rb', 'ruby')).toBeUndefined();
  });
  it('returns undefined for an unmapped symbol target (D7 coverage layering)', () => {
    const st = new SymbolTable(); st.declare('csharp', 'X.Y', 'vendor/x.cs');
    const r = makeResolver({ ownerIndex: owner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.resolve({ kind: 'symbol', symbolKey: 'X.Y' }, 'src/a.cs', 'csharp')).toBeUndefined();
  });
  it('returns undefined for an ambiguous symbol', () => {
    const st = new SymbolTable(); st.declare('csharp', 'A', 'src/b.cs'); st.declare('csharp', 'A', 'src/c.cs');
    const r = makeResolver({ ownerIndex: owner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.resolve({ kind: 'symbol', symbolKey: 'A' }, 'src/a.cs', 'csharp')).toBeUndefined();
  });
  it('resolves a path hint via the injected resolver', () => {
    const r = makeResolver({ ownerIndex: owner, symbolTable: new SymbolTable(), resolvePathToFile: () => 'src/b.cs' });
    expect(r.resolve({ kind: 'path', specifier: './b' }, 'src/a.cs', 'csharp')).toEqual({ owner: 'b', resolvedFile: 'src/b.cs' });
  });
});

// The tri-state probe is the load-bearing addition: it lets the ordered walk distinguish a
// nearer AMBIGUOUS candidate (stop with silence) from an ABSENT one (continue). For a
// one-element group the outcome is byte-equivalent to `resolve` (resolved → edge; ambiguous
// or absent → no edge), but the classification itself MUST be three-valued.
describe('resolver.classify — tri-state (resolved / ambiguous / absent)', () => {
  it('symbol: a UNIQUE mapped definition is `resolved` with its owner + file', () => {
    const st = new SymbolTable(); st.declare('csharp', 'Foo.Bar', 'src/b.cs');
    const r = makeResolver({ ownerIndex: owner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.classify({ kind: 'symbol', symbolKey: 'Foo.Bar' }, 'src/a.cs', 'csharp')).toEqual({
      kind: 'resolved', owner: 'b', resolvedFile: 'src/b.cs',
    });
  });
  it('symbol: 2+ definitions is `ambiguous` (the case `resolveUnique` collapsed to undefined)', () => {
    const st = new SymbolTable(); st.declare('csharp', 'A', 'src/b.cs'); st.declare('csharp', 'A', 'src/c.cs');
    const r = makeResolver({ ownerIndex: owner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.classify({ kind: 'symbol', symbolKey: 'A' }, 'src/a.cs', 'csharp')).toEqual({ kind: 'ambiguous' });
  });
  it('symbol: no definition is `absent`', () => {
    const r = makeResolver({ ownerIndex: owner, symbolTable: new SymbolTable(), resolvePathToFile: () => undefined });
    expect(r.classify({ kind: 'symbol', symbolKey: 'Nope' }, 'src/a.cs', 'csharp')).toEqual({ kind: 'absent' });
  });
  it('symbol: a UNIQUE but UNMAPPED definition is `absent` (D7 non-event — continue, never ambiguous)', () => {
    const st = new SymbolTable(); st.declare('csharp', 'X.Y', 'vendor/x.cs'); // ownerOf(vendor/x.cs) = undefined
    const r = makeResolver({ ownerIndex: owner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.classify({ kind: 'symbol', symbolKey: 'X.Y' }, 'src/a.cs', 'csharp')).toEqual({ kind: 'absent' });
  });
  it('path: a mapped file is `resolved`; the path axis never yields `ambiguous`', () => {
    const r = makeResolver({ ownerIndex: owner, symbolTable: new SymbolTable(), resolvePathToFile: () => 'src/b.cs' });
    expect(r.classify({ kind: 'path', specifier: './b' }, 'src/a.cs', 'csharp')).toEqual({
      kind: 'resolved', owner: 'b', resolvedFile: 'src/b.cs',
    });
  });
  it('path: an unresolved specifier is `absent`', () => {
    const r = makeResolver({ ownerIndex: owner, symbolTable: new SymbolTable(), resolvePathToFile: () => undefined });
    expect(r.classify({ kind: 'path', specifier: './nope' }, 'src/a.cs', 'csharp')).toEqual({ kind: 'absent' });
  });
  it('path: a resolved-but-UNMAPPED file is `absent` (D7)', () => {
    const r = makeResolver({ ownerIndex: owner, symbolTable: new SymbolTable(), resolvePathToFile: () => 'vendor/x.cs' });
    expect(r.classify({ kind: 'path', specifier: './x' }, 'src/a.cs', 'csharp')).toEqual({ kind: 'absent' });
  });
});

// Ruby root-anchoring: a multi-segment constant `A::B::C` resolves to an in-repo
// declaration ONLY when its ROOT `A` is itself a declared in-repo symbol. A compact
// reopening of an external constant (`module Rack::Handler` with no in-repo `Rack`) is thus
// silenced — the zero-FP fix for the sinatra `defined?(Rackup::Handler)` mis-binding.
describe('resolver — Ruby root-anchoring (multi-segment resolves only when its ROOT is in-repo)', () => {
  const rbOwner = { ownerOf: (f) => (f === 'lib/x.rb' ? 'x' : undefined) };
  const rubyTable = (...decls) => {
    const st = new SymbolTable();
    for (const [k, f] of decls) st.declare('ruby', k, f);
    return st;
  };

  it('classify: a compact constant whose ROOT is NOT in-repo is `absent` (reopened-external)', () => {
    const st = rubyTable(['Rackup::Handler', 'lib/x.rb']); // only the compact key; `Rackup` unanchored
    const r = makeResolver({ ownerIndex: rbOwner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.classify({ kind: 'symbol', symbolKey: 'Rackup::Handler' }, 'lib/a.rb', 'ruby')).toEqual({ kind: 'absent' });
  });
  it('resolve: a root-unanchored compact constant does not resolve', () => {
    const st = rubyTable(['Rackup::Handler', 'lib/x.rb']);
    const r = makeResolver({ ownerIndex: rbOwner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.resolve({ kind: 'symbol', symbolKey: 'Rackup::Handler' }, 'lib/a.rb', 'ruby')).toBeUndefined();
  });
  it('classify: when the ROOT is anchored in-repo (a bare `module Rackup`), the constant resolves', () => {
    const st = rubyTable(['Rackup', 'lib/x.rb'], ['Rackup::Handler', 'lib/x.rb']);
    const r = makeResolver({ ownerIndex: rbOwner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.classify({ kind: 'symbol', symbolKey: 'Rackup::Handler' }, 'lib/a.rb', 'ruby')).toEqual({
      kind: 'resolved', owner: 'x', resolvedFile: 'lib/x.rb',
    });
  });
  it('resolve: a root-anchored constant resolves to its owner', () => {
    const st = rubyTable(['Rackup', 'lib/x.rb'], ['Rackup::Handler', 'lib/x.rb']);
    const r = makeResolver({ ownerIndex: rbOwner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.resolve({ kind: 'symbol', symbolKey: 'Rackup::Handler' }, 'lib/a.rb', 'ruby')).toEqual({
      owner: 'x', resolvedFile: 'lib/x.rb',
    });
  });
  it('a single-segment Ruby constant is its own root → not subject to the guard', () => {
    const st = rubyTable(['Helper', 'lib/x.rb']);
    const r = makeResolver({ ownerIndex: rbOwner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.classify({ kind: 'symbol', symbolKey: 'Helper' }, 'lib/a.rb', 'ruby')).toEqual({
      kind: 'resolved', owner: 'x', resolvedFile: 'lib/x.rb',
    });
  });
  it('RUBY-ONLY: a C# `A.B` resolves even though its root `A` is not a standalone symbol', () => {
    const st = new SymbolTable(); st.declare('csharp', 'A.B', 'src/b.cs');
    const r = makeResolver({ ownerIndex: owner, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.classify({ kind: 'symbol', symbolKey: 'A.B' }, 'src/a.cs', 'csharp')).toEqual({
      kind: 'resolved', owner: 'b', resolvedFile: 'src/b.cs',
    });
  });
});

// SymbolTable defCount/has — the count accessors the tri-state probe is built on.
describe('SymbolTable.defCount / has', () => {
  it('counts distinct defining files and reports presence', () => {
    const st = new SymbolTable();
    expect(st.defCount('csharp', 'A')).toBe(0);
    expect(st.has('csharp', 'A')).toBe(false);
    st.declare('csharp', 'A', 'src/b.cs');
    expect(st.defCount('csharp', 'A')).toBe(1);
    expect(st.has('csharp', 'A')).toBe(true);
    st.declare('csharp', 'A', 'src/c.cs');
    expect(st.defCount('csharp', 'A')).toBe(2);
    expect(st.has('csharp', 'A')).toBe(true);
    // resolveUnique is unchanged: exactly-one-or-undefined.
    expect(st.resolveUnique('csharp', 'A')).toBeUndefined();
  });
});

describe('resolver — Ruby lexical gates and external roots', () => {
  const rbOwner = { ownerOf: (f) => (f.startsWith('lib/') ? f.split('/')[1] : undefined) };
  const table = (...decls) => {
    const st = new SymbolTable();
    for (const [k, f] of decls) st.declare('ruby', k, f);
    return st;
  };
  const resolverFor = (st) =>
    makeResolver({ ownerIndex: rbOwner, symbolTable: st, resolvePathToFile: () => undefined });

  it('a core class reopened in-repo is external: absent, even as the only declaration', () => {
    const r = resolverFor(table(['String', 'lib/coreext/string.rb']));
    expect(r.classify({ kind: 'symbol', symbolKey: 'String' }, 'lib/a/x.rb', 'ruby')).toEqual({ kind: 'absent' });
    expect(r.resolve({ kind: 'symbol', symbolKey: 'String' }, 'lib/a/x.rb', 'ruby')).toBeUndefined();
    expect(r.resolveFile({ kind: 'symbol', symbolKey: 'String' }, 'lib/a/x.rb', 'ruby')).toBeUndefined();
  });

  it('a framework namespace reopened by a nested module is external', () => {
    const r = resolverFor(table(['ActiveRecord', 'lib/init/ar.rb'], ['ActiveRecord::Base', 'lib/init/ar.rb']));
    expect(r.classify({ kind: 'symbol', symbolKey: 'ActiveRecord::Base' }, 'lib/a/x.rb', 'ruby')).toEqual({ kind: 'absent' });
  });

  it('rubyAnchor: the first segment exists but the member does not → ambiguous (stop, never fall through)', () => {
    const r = resolverFor(table(['Shop', 'lib/shop/s.rb'], ['Shop::Billing', 'lib/shop/s.rb']));
    const hint = { kind: 'symbol', symbolKey: 'Shop::Billing::Invoice', rubyAnchor: 'Shop::Billing' };
    expect(r.classify(hint, 'lib/a/x.rb', 'ruby')).toEqual({ kind: 'ambiguous' });
    expect(r.resolve(hint, 'lib/a/x.rb', 'ruby')).toBeUndefined();
  });

  it('rubyAnchor: the first segment does not exist either → absent (continue outward)', () => {
    const r = resolverFor(table(['Shop', 'lib/shop/s.rb']));
    const hint = { kind: 'symbol', symbolKey: 'Shop::Billing::Invoice', rubyAnchor: 'Shop::Billing' };
    expect(r.classify(hint, 'lib/a/x.rb', 'ruby')).toEqual({ kind: 'absent' });
  });

  it('rubyInheritGuard: a same-named nested constant anywhere silences the top-level fallback', () => {
    const r = resolverFor(table(['Order', 'lib/models/order.rb'], ['Admin', 'lib/admin/o.rb'], ['Admin::Order', 'lib/admin/o.rb']));
    const guarded = { kind: 'symbol', symbolKey: 'Order', rubyInheritGuard: 'Order' };
    expect(r.classify(guarded, 'lib/a/x.rb', 'ruby')).toEqual({ kind: 'ambiguous' });
    const r2 = resolverFor(table(['Order', 'lib/models/order.rb']));
    expect(r2.classify(guarded, 'lib/a/x.rb', 'ruby')).toEqual({
      kind: 'resolved', owner: 'models', resolvedFile: 'lib/models/order.rb',
    });
  });
});

// Java and Kotlin share one JVM namespace (symbol-table.ts); Kotlin star imports and Java's
// source-root-miss fallback collapse by owner; a Kotlin file's incompleteness markers only
// ever keep an ambiguity, never create a binding.
describe('resolver — the shared JVM namespace', () => {
  const owners = { 'k/A.kt': 'k', 'j/B.java': 'j', 'x/X.kt': 'x', 'y/Y.kt': 'y', 'k/A2.kt': 'k' };
  const ownerIndex = { ownerOf: (f) => owners[f] };
  const mk = (st, probe = () => undefined) =>
    makeResolver({ ownerIndex, symbolTable: st, resolvePathToFile: probe });

  it('a Kotlin symbol resolves to a Java declaration and a Java inline FQN to a Kotlin one', () => {
    const st = new SymbolTable();
    st.declare('java', 'a.B', 'j/B.java');
    st.declare('kotlin', 'a.A', 'k/A.kt');
    const r = mk(st);
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.B' }, 'k/A.kt', 'kotlin')).toEqual({ kind: 'resolved', owner: 'j', resolvedFile: 'j/B.java' });
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.A' }, 'j/B.java', 'java')).toEqual({ kind: 'resolved', owner: 'k', resolvedFile: 'k/A.kt' });
    // other languages keep their own namespace
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.B' }, 'z.cs', 'csharp')).toEqual({ kind: 'absent' });
  });

  it('a Java import the source-root probe misses falls back to the JVM namespace (type, and package by owner)', () => {
    const st = new SymbolTable();
    st.declare('kotlin', 'a.A', 'k/A.kt');
    st.declare('kotlin', 'a.A2', 'k/A2.kt');
    st.declare('kotlin', 's.X', 'x/X.kt');
    st.declare('kotlin', 's.Y', 'y/Y.kt');
    const r = mk(st);
    expect(r.classify({ kind: 'path', specifier: 'a.A' }, 'j/B.java', 'java')).toEqual({ kind: 'resolved', owner: 'k', resolvedFile: 'k/A.kt' });
    expect(r.classify({ kind: 'path', specifier: 'a', isPackage: true }, 'j/B.java', 'java')).toMatchObject({ kind: 'resolved', owner: 'k' });
    expect(r.classify({ kind: 'path', specifier: 's', isPackage: true }, 'j/B.java', 'java')).toEqual({ kind: 'ambiguous' });
    expect(r.resolveFile({ kind: 'path', specifier: 'a.A' }, 'j/B.java', 'java')).toBe('k/A.kt');
    // a probe HIT is never second-guessed, and a non-Java path miss never falls back
    expect(mk(st, () => 'j/B.java').classify({ kind: 'path', specifier: 'a.A' }, 'x/X.kt', 'java')).toMatchObject({ kind: 'resolved', owner: 'j' });
    expect(r.classify({ kind: 'path', specifier: 'a.A' }, 'z.php', 'php')).toEqual({ kind: 'absent' });
  });

  it('a Kotlin star hint `<pkg>.*` collapses the package by owner; a classifier star binds the classifier', () => {
    const st = new SymbolTable();
    st.declare('kotlin', 'a.A', 'k/A.kt');
    st.declare('kotlin', 'a.f', 'k/A2.kt');
    st.declare('kotlin', 'a.sub.Z', 'x/X.kt'); // a sub-package member is not a member of `a`
    st.declare('kotlin', 'e.Colors', 'y/Y.kt');
    const r = mk(st);
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.*' }, 'j/B.java', 'kotlin')).toMatchObject({ kind: 'resolved', owner: 'k' });
    expect(r.classify({ kind: 'symbol', symbolKey: 'e.Colors.*' }, 'j/B.java', 'kotlin')).toMatchObject({ kind: 'resolved', owner: 'y' });
    expect(r.classify({ kind: 'symbol', symbolKey: 'nothing.*' }, 'j/B.java', 'kotlin')).toEqual({ kind: 'absent' });
    st.declare('kotlin', 'a.Other', 'x/X.kt');
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.*' }, 'j/B.java', 'kotlin')).toEqual({ kind: 'ambiguous' });
  });

  it('incompleteness markers: never bind alone, keep the ambiguity of another file, cover only their own package', () => {
    const st = new SymbolTable();
    st.declare('kotlin', 'a.*', 'x/X.kt'); // x may declare anything in package `a`
    st.declare('kotlin', 'a.T', 'y/Y.kt');
    st.declare('kotlin', 'a.b.C', 'y/Y.kt');
    st.declare('kotlin', 'a.U', 'x/X.kt');
    const r = mk(st);
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.Nowhere' }, 'k/A.kt', 'kotlin')).toEqual({ kind: 'absent' });
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.T' }, 'k/A.kt', 'kotlin')).toEqual({ kind: 'ambiguous' });
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.U' }, 'k/A.kt', 'kotlin')).toMatchObject({ kind: 'resolved', owner: 'x' });
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.b.C' }, 'k/A.kt', 'kotlin')).toMatchObject({ kind: 'resolved', owner: 'y' });
    // the Java fallback honours the same markers
    expect(r.classify({ kind: 'path', specifier: 'a.T' }, 'j/B.java', 'java')).toEqual({ kind: 'ambiguous' });
  });

  it('a type-members marker `<pkg>.<T>+*` keeps a nested key ambiguous but leaves the type itself alone', () => {
    const st = new SymbolTable();
    st.declare('kotlin', 'p.Box', 'x/X.kt');
    st.declare('kotlin', 'p.Box+*', 'x/X.kt');
    st.declare('kotlin', 'q.Box', 'y/Y.kt');
    st.declare('kotlin', 'q.Box+Inner', 'y/Y.kt');
    st.declare('kotlin', 'q.Box+*', 'k/A.kt'); // another file lost members of a same-named q.Box
    const r = mk(st);
    expect(r.classify({ kind: 'symbol', symbolKey: 'p.Box' }, 'k/A.kt', 'kotlin')).toMatchObject({ kind: 'resolved', owner: 'x' });
    expect(r.classify({ kind: 'symbol', symbolKey: 'q.Box.Inner' }, 'j/B.java', 'kotlin')).toEqual({ kind: 'ambiguous' });
  });
});

describe('resolver — JVM route edge branches', () => {
  it('resolveFile follows the JVM route for symbols, stars and Java probe misses', () => {
    const st = new SymbolTable();
    st.declare('kotlin', 'a.A', 'k/A.kt');
    st.declare('kotlin', 'a.B', 'x/B.kt');
    st.declare('kotlin', 'u.U', 'vendor/U.kt'); // unmapped
    const owners = { 'k/A.kt': 'k', 'x/B.kt': 'x' };
    const r = makeResolver({ ownerIndex: { ownerOf: (f) => owners[f] }, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.resolveFile({ kind: 'symbol', symbolKey: 'a.A' }, 'z.kt', 'kotlin')).toBe('k/A.kt');
    expect(r.resolveFile({ kind: 'symbol', symbolKey: 'a.*' }, 'z.kt', 'kotlin')).toBeUndefined(); // split → ambiguous
    expect(r.resolveFile({ kind: 'symbol', symbolKey: 'u.*' }, 'z.kt', 'kotlin')).toBe('vendor/U.kt'); // no owner → a file anyway
    expect(r.classify({ kind: 'symbol', symbolKey: 'u.*' }, 'z.kt', 'kotlin')).toEqual({ kind: 'absent' });
    expect(r.resolveFile({ kind: 'path', specifier: 'a.A' }, 'z.java', 'java')).toBe('k/A.kt');
    expect(r.resolveFile({ kind: 'path', specifier: 'nope.X' }, 'z.java', 'java')).toBeUndefined();
    expect(r.resolve({ kind: 'path', specifier: 'a.A' }, 'z.java', 'java')).toEqual({ owner: 'k', resolvedFile: 'k/A.kt' });
    expect(r.resolve({ kind: 'path', specifier: 'a', isPackage: true }, 'z.java', 'java')).toBeUndefined();
    expect(r.resolve({ kind: 'symbol', symbolKey: 'a.B' }, 'z.kt', 'kotlin')).toEqual({ owner: 'x', resolvedFile: 'x/B.kt' });
    expect(r.resolve({ kind: 'symbol', symbolKey: 'u.U' }, 'z.kt', 'kotlin')).toBeUndefined();
  });

  it('a star over a package with an unmapped file still collapses to the one owner', () => {
    const st = new SymbolTable();
    st.declare('kotlin', 'a.A', 'k/A.kt');
    st.declare('kotlin', 'a.V', 'vendor/V.kt');
    const r = makeResolver({ ownerIndex: { ownerOf: (f) => (f === 'k/A.kt' ? 'k' : undefined) }, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.*' }, 'z.kt', 'kotlin')).toEqual({ kind: 'resolved', owner: 'k', resolvedFile: 'k/A.kt' });
  });

  it('a set / nestedOnly hint in a JVM language takes the generic symbol route', () => {
    const st = new SymbolTable();
    st.declare('java', 'a.A', 'k/A.kt');
    const r = makeResolver({ ownerIndex: { ownerOf: () => 'k' }, symbolTable: st, resolvePathToFile: () => undefined });
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.A', set: [{ symbolKey: 'a.A' }] }, 'z.java', 'java')).toMatchObject({ kind: 'resolved' });
    expect(r.resolveFile({ kind: 'symbol', symbolKey: 'a.A', nestedOnly: true }, 'z.java', 'java')).toBeUndefined();
    expect(r.resolveFile({ kind: 'symbol', symbolKey: 'X' }, 'z.rb', 'ruby')).toBeUndefined();
  });
});

// B4: ambiguity is counted by OWNER NODE, not by file. A declaration split across several files
// of ONE node (C# partial classes, `Result`/`Result<T>` in separate files, Kotlin expect/actual,
// overloads spread over files) names exactly one target; only a split across 2+ nodes — or one
// involving an unmapped file — stays ambiguous. Language-agnostic by construction.
describe('resolver — owner-node ambiguity (B4)', () => {
  const byDir = { ownerOf: (f) => (f.startsWith('vendor/') ? undefined : f.split('/')[1]) };
  for (const language of ['csharp', 'kotlin']) {
    it(`${language}: 2 files of the SAME node resolve to that node (first file reported)`, () => {
      const st = new SymbolTable();
      st.declare(language, 'app.Thing', 'src/core/b.x');
      st.declare(language, 'app.Thing', 'src/core/a.x');
      const r = makeResolver({ ownerIndex: byDir, symbolTable: st, resolvePathToFile: () => undefined });
      expect(r.classify({ kind: 'symbol', symbolKey: 'app.Thing' }, 'src/use/u.x', language)).toEqual({
        kind: 'resolved', owner: 'core', resolvedFile: 'src/core/a.x',
      });
      expect(r.resolve({ kind: 'symbol', symbolKey: 'app.Thing' }, 'src/use/u.x', language)).toEqual({
        owner: 'core', resolvedFile: 'src/core/a.x',
      });
    });
    it(`${language}: files in 2 different nodes stay ambiguous`, () => {
      const st = new SymbolTable();
      st.declare(language, 'app.Thing', 'src/core/a.x');
      st.declare(language, 'app.Thing', 'src/other/a.x');
      const r = makeResolver({ ownerIndex: byDir, symbolTable: st, resolvePathToFile: () => undefined });
      expect(r.classify({ kind: 'symbol', symbolKey: 'app.Thing' }, 'src/use/u.x', language)).toEqual({ kind: 'ambiguous' });
      expect(r.resolve({ kind: 'symbol', symbolKey: 'app.Thing' }, 'src/use/u.x', language)).toBeUndefined();
    });
    it(`${language}: a mapped file plus an UNMAPPED file stays ambiguous (the unmapped one may be the binding)`, () => {
      const st = new SymbolTable();
      st.declare(language, 'app.Thing', 'src/core/a.x');
      st.declare(language, 'app.Thing', 'vendor/a.x');
      const r = makeResolver({ ownerIndex: byDir, symbolTable: st, resolvePathToFile: () => undefined });
      expect(r.classify({ kind: 'symbol', symbolKey: 'app.Thing' }, 'src/use/u.x', language)).toEqual({ kind: 'ambiguous' });
    });
  }
  it('a symbol SET (CS0104) whose members all live in one node resolves to it', () => {
    const st = new SymbolTable();
    st.declare('csharp', 'A.Foo', 'src/core/a.cs');
    st.declare('csharp', 'B.Foo', 'src/core/b.cs');
    const r = makeResolver({ ownerIndex: byDir, symbolTable: st, resolvePathToFile: () => undefined });
    const set = [{ symbolKey: 'A.Foo' }, { symbolKey: 'B.Foo' }];
    expect(r.classify({ kind: 'symbol', symbolKey: 'A.Foo', set }, 'src/use/u.cs', 'csharp')).toEqual({
      kind: 'resolved', owner: 'core', resolvedFile: 'src/core/a.cs',
    });
  });
});

// B4 meets the Kotlin incompleteness markers: an unreadable declaration in the SAME node as the
// definers can only name that node again, so it never makes the lookup ambiguous; a marker in a
// DIFFERENT node (or an unmapped file) still fails closed.
describe('resolver — owner collapse with Kotlin incompleteness markers', () => {
  const byDir = { ownerOf: (f) => (f.startsWith('vendor/') ? undefined : f.split('/')[1]) };
  const mk = (st) => makeResolver({ ownerIndex: byDir, symbolTable: st, resolvePathToFile: () => undefined });

  it('a marker file in the same node as the definer keeps the edge', () => {
    const st = new SymbolTable();
    st.declare('kotlin', 'a.T', 'src/core/T.kt');
    st.declare('kotlin', 'a.*', 'src/core/Broken.kt');
    expect(mk(st).classify({ kind: 'symbol', symbolKey: 'a.T' }, 'src/use/U.kt', 'kotlin')).toEqual({
      kind: 'resolved', owner: 'core', resolvedFile: 'src/core/T.kt',
    });
  });

  it('a marker file in another node, or an unmapped one, keeps the lookup ambiguous', () => {
    const st = new SymbolTable();
    st.declare('kotlin', 'a.T', 'src/core/T.kt');
    st.declare('kotlin', 'a.*', 'src/other/Broken.kt');
    expect(mk(st).classify({ kind: 'symbol', symbolKey: 'a.T' }, 'src/use/U.kt', 'kotlin')).toEqual({ kind: 'ambiguous' });
    const st2 = new SymbolTable();
    st2.declare('kotlin', 'a.T', 'src/core/T.kt');
    st2.declare('kotlin', 'a.*', 'vendor/Broken.kt');
    expect(mk(st2).classify({ kind: 'symbol', symbolKey: 'a.T' }, 'src/use/U.kt', 'kotlin')).toEqual({ kind: 'ambiguous' });
  });

  it('several definers of one node plus a same-node marker bind; a foreign marker still silences them', () => {
    const st = new SymbolTable();
    st.declare('kotlin', 'a.T', 'src/core/T.kt');
    st.declare('kotlin', 'a.T', 'src/core/TActual.kt');
    st.declare('kotlin', 'a.T+*', 'src/core/TActual.kt');
    const r = mk(st);
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.T' }, 'src/use/U.kt', 'kotlin')).toMatchObject({ kind: 'resolved', owner: 'core' });
    st.declare('kotlin', 'a.*', 'src/other/Broken.kt');
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.T' }, 'src/use/U.kt', 'kotlin')).toEqual({ kind: 'ambiguous' });
  });

  it('a lone unmapped definer with a marker elsewhere stays ambiguous (fail closed, as before)', () => {
    const st = new SymbolTable();
    st.declare('kotlin', 'a.T', 'vendor/T.kt');
    st.declare('kotlin', 'a.*', 'src/core/Broken.kt');
    expect(mk(st).classify({ kind: 'symbol', symbolKey: 'a.T' }, 'src/use/U.kt', 'kotlin')).toEqual({ kind: 'ambiguous' });
    const st2 = new SymbolTable();
    st2.declare('kotlin', 'a.T', 'vendor/T.kt');
    expect(mk(st2).classify({ kind: 'symbol', symbolKey: 'a.T' }, 'src/use/U.kt', 'kotlin')).toEqual({ kind: 'absent' });
  });
});

// Issue 014: the C# reference filter. `reach` is the predicate buildCsharpReachability builds; here a hand-written one, so the resolver's use of it is held apart from the graph.
describe('resolver — the C# reach filter', () => {
  const owners = { ownerOf: (f) => f.split('/')[1] };
  const reachBy = (table) => (from, target) => table[`${from}>${target}`] ?? 'reachable';
  const mk = (st, reach) => makeResolver({ ownerIndex: owners, symbolTable: st, resolvePathToFile: () => undefined, reach });
  const hint = { kind: 'symbol', symbolKey: 'N.T' };

  it('drops a definer the caller cannot reach, so the candidate is absent, never a binding', () => {
    const st = new SymbolTable(); st.declare('csharp', 'N.T', 'src/lib/T.cs');
    const reach = reachBy({ 'src/app/A.cs>src/lib/T.cs': 'unreachable' });
    expect(mk(st, reach).classify(hint, 'src/app/A.cs', 'csharp')).toEqual({ kind: 'absent' });
    expect(mk(st, reach).resolve(hint, 'src/app/A.cs', 'csharp')).toBeUndefined();
    expect(mk(st, reach).resolveFile(hint, 'src/app/A.cs', 'csharp')).toBeUndefined();
    expect(mk(st, undefined).classify(hint, 'src/app/A.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'lib' });
  });

  it('turns an ambiguity between two owners into a binding when one of them is out of reach', () => {
    const st = new SymbolTable(); st.declare('csharp', 'N.T', 'src/one/T.cs'); st.declare('csharp', 'N.T', 'src/two/T.cs');
    const reach = reachBy({ 'src/app/A.cs>src/two/T.cs': 'unreachable' });
    expect(mk(st, undefined).classify(hint, 'src/app/A.cs', 'csharp')).toEqual({ kind: 'ambiguous' });
    expect(mk(st, reach).classify(hint, 'src/app/A.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'one', resolvedFile: 'src/one/T.cs' });
    expect(mk(st, reach).resolveFile(hint, 'src/app/A.cs', 'csharp')).toBe('src/one/T.cs');
  });

  it('prefers the definer of the caller\'s own project to a referenced one of the same name', () => {
    const st = new SymbolTable(); st.declare('csharp', 'N.T', 'src/app/T.cs'); st.declare('csharp', 'N.T', 'src/lib/T.cs');
    const reach = reachBy({ 'src/app/A.cs>src/app/T.cs': 'same' });
    expect(mk(st, reach).classify(hint, 'src/app/A.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'app' });
    // Without a definer of its own project the two referenced owners stay ambiguous.
    expect(mk(st, reachBy({})).classify(hint, 'src/app/A.cs', 'csharp')).toEqual({ kind: 'ambiguous' });
  });

  it('filters the members of a set hint, each of them', () => {
    const st = new SymbolTable(); st.declare('csharp', 'A.T', 'src/one/T.cs'); st.declare('csharp', 'B.T', 'src/two/T.cs');
    const set = { kind: 'symbol', symbolKey: 'A.T', set: [{ symbolKey: 'A.T' }, { symbolKey: 'B.T' }] };
    const reach = reachBy({ 'src/app/A.cs>src/two/T.cs': 'unreachable' });
    expect(mk(st, undefined).classify(set, 'src/app/A.cs', 'csharp')).toEqual({ kind: 'ambiguous' });
    expect(mk(st, reach).classify(set, 'src/app/A.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'one' });
  });

  it('drops a definer in another project whose declarations of the name are all internal, unless its project names the caller as a friend', () => {
    const st = new SymbolTable();
    st.declare('csharp', 'N.T', 'src/one/T.cs');
    st.declare('csharp', 'N.T', 'src/two/T.cs'); st.declare('csharp', 'internal:N.T', 'src/two/T.cs');
    const withFriends = (friend) => Object.assign(reachBy({}), { internalsVisible: (from, target) => target !== 'src/two/T.cs' || friend });
    expect(mk(st, withFriends(false)).classify(hint, 'src/app/A.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'one', resolvedFile: 'src/one/T.cs' });
    expect(mk(st, withFriends(true)).classify(hint, 'src/app/A.cs', 'csharp')).toEqual({ kind: 'ambiguous' });
    // Without the member nothing is read as internal, and a caller of the same compilation sees the internal one.
    expect(mk(st, reachBy({})).classify(hint, 'src/app/A.cs', 'csharp')).toEqual({ kind: 'ambiguous' });
    const sameAsTwo = Object.assign(reachBy({ 'src/two/B.cs>src/two/T.cs': 'same' }), { internalsVisible: () => false });
    expect(mk(st, sameAsTwo).classify(hint, 'src/two/B.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'two' });
  });

  it('keeps a definer that declares one of the keys a hint reads without the internal marker', () => {
    const st = new SymbolTable();
    st.declare('csharp', 'N.Outer', 'src/two/T.cs');
    st.declare('csharp', 'N.Outer+T', 'src/two/T.cs');
    st.declare('csharp', 'N.Outer.T', 'src/two/T.cs'); st.declare('csharp', 'internal:N.Outer.T', 'src/two/T.cs');
    const closed = Object.assign(reachBy({}), { internalsVisible: () => false });
    expect(mk(st, closed).classify({ kind: 'symbol', symbolKey: 'N.Outer.T' }, 'src/app/A.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'two' });
    st.declare('csharp', 'internal:N.Outer+T', 'src/two/T.cs');
    expect(mk(st, closed).classify({ kind: 'symbol', symbolKey: 'N.Outer.T' }, 'src/app/A.cs', 'csharp')).toEqual({ kind: 'absent' });
  });

  it('never consults the predicate for another language', () => {
    const st = new SymbolTable(); st.declare('kotlin', 'N.T', 'src/lib/T.kt');
    const asked = [];
    const reach = (from, target) => { asked.push([from, target]); return 'unreachable'; };
    expect(mk(st, reach).classify(hint, 'src/app/A.kt', 'kotlin')).toMatchObject({ kind: 'resolved', owner: 'lib' });
    expect(asked).toEqual([]);
  });
});

// Issue 164: the global Program of C# is one name whether declared or synthesized from top-level statements.
describe('resolver — the C# global Program under a reference graph', () => {
  const owners = { ownerOf: (f) => f.split('/')[1] };
  const mk = (st, reach) => makeResolver({ ownerIndex: owners, symbolTable: st, resolvePathToFile: () => undefined, reach });
  const IMPLICIT = '<Program>$';
  const program = { kind: 'symbol', symbolKey: 'Program' };
  const implicit = { kind: 'symbol', symbolKey: IMPLICIT };
  const declared = () => {
    const st = new SymbolTable();
    st.declare('csharp', 'Program', 'src/lib/Program.cs');
    st.declare('csharp', IMPLICIT, 'src/web/Program.cs');
    return st;
  };
  const known = (answers) => (from, target) => answers[target] ?? 'reachable';

  it('chooses among the declared and the implicit class together when the graph says something about each', () => {
    const both = known({});
    expect(mk(declared(), both).classify(program, 'src/tests/T.cs', 'csharp')).toEqual({ kind: 'ambiguous' });
    expect(mk(declared(), both).classify(implicit, 'src/tests/T.cs', 'csharp')).toEqual({ kind: 'ambiguous' });
    const onlyImplicit = known({ 'src/lib/Program.cs': 'unreachable' });
    expect(mk(declared(), onlyImplicit).classify(program, 'src/tests/T.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'web' });
    const own = known({ 'src/web/Program.cs': 'same' });
    expect(mk(declared(), own).classify(program, 'src/web/H.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'web' });
  });

  it('keeps the order of a pass without a graph, the declared class first, where the graph can say nothing about a definer', () => {
    const unknown = known({ 'src/web/Program.cs': 'unknown' });
    expect(mk(declared(), unknown).classify(program, 'src/tests/T.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'lib' });
    expect(mk(declared(), unknown).classify(implicit, 'src/tests/T.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'web' });
    const droppedStill = known({ 'src/web/Program.cs': 'unknown', 'src/lib/Program.cs': 'unreachable' });
    expect(mk(declared(), droppedStill).classify(program, 'src/tests/T.cs', 'csharp')).toEqual({ kind: 'absent' });
  });

  it('does not join the two keys without a graph, and does not join a nested or set hint', () => {
    expect(mk(declared(), undefined).classify(program, 'src/tests/T.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'lib' });
    const nested = { kind: 'symbol', symbolKey: 'Program', nestedOnly: true };
    expect(mk(declared(), known({})).classify(nested, 'src/tests/T.cs', 'csharp')).toEqual({ kind: 'absent' });
    const set = { kind: 'symbol', symbolKey: 'Program', set: [{ symbolKey: 'Program' }] };
    expect(mk(declared(), known({})).classify(set, 'src/tests/T.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'lib' });
  });
});

// A same-package hint (Java, Kotlin) sees only the definers its source set can see: main code never sees a test class, a test sees main.
describe('resolver — same-package hints and source sets', () => {
  const jvmOwner = { ownerOf: (f) => ({ 'm/src/main/java/a/Owner.java': 'main', 'm/src/test/java/a/Owner.java': 'tests', 'm/src/test/java/a/Fixture.java': 'tests' })[f] };
  const table = () => {
    const st = new SymbolTable();
    st.declare('java', 'a.Owner', 'm/src/main/java/a/Owner.java');
    st.declare('java', 'a.Fixture', 'm/src/test/java/a/Fixture.java');
    return st;
  };
  const make = (st) => makeResolver({ ownerIndex: jvmOwner, symbolTable: st, resolvePathToFile: () => undefined });
  const fromMain = 'm/src/main/java/a/Use.java';
  const fromTest = 'm/src/test/java/a/UseTest.java';
  const same = (symbolKey) => ({ kind: 'symbol', symbolKey, samePackage: true });

  it('a test file sees main, a main file never sees a test class', () => {
    const r = make(table());
    expect(r.classify(same('a.Owner'), fromTest, 'java')).toEqual({ kind: 'resolved', owner: 'main', resolvedFile: 'm/src/main/java/a/Owner.java' });
    expect(r.classify(same('a.Fixture'), fromMain, 'java')).toEqual({ kind: 'absent' });
    expect(r.classify(same('a.Fixture'), fromTest, 'java')).toEqual({ kind: 'resolved', owner: 'tests', resolvedFile: 'm/src/test/java/a/Fixture.java' });
    expect(r.resolve(same('a.Fixture'), fromMain, 'java')).toBeUndefined();
    expect(r.resolveFile(same('a.Fixture'), fromMain, 'java')).toBeUndefined();
    expect(r.resolveFile(same('a.Owner'), fromTest, 'java')).toBe('m/src/main/java/a/Owner.java');
  });

  it('a hint without the flag counts every definer, as an import does', () => {
    const r = make(table());
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.Fixture' }, fromMain, 'java')).toEqual({ kind: 'resolved', owner: 'tests', resolvedFile: 'm/src/test/java/a/Fixture.java' });
  });

  it('a test copy of a main class: a test file sees both owners (ambiguous), a main file only its own', () => {
    const st = table();
    st.declare('java', 'a.Owner', 'm/src/test/java/a/Owner.java');
    const r = make(st);
    expect(r.classify(same('a.Owner'), fromTest, 'java')).toEqual({ kind: 'ambiguous' });
    // From main the test copy is not seen, so the main one binds alone.
    expect(r.classify(same('a.Owner'), fromMain, 'java')).toEqual({ kind: 'resolved', owner: 'main', resolvedFile: 'm/src/main/java/a/Owner.java' });
  });

  it('an incompleteness marker of an invisible source set creates no ambiguity', () => {
    const st = table();
    st.declare('kotlin', 'a.*', 'm/src/test/java/a/Fixture.java');
    const r = make(st);
    expect(r.classify(same('a.Owner'), fromMain, 'java').kind).toBe('resolved');
    expect(r.classify({ kind: 'symbol', symbolKey: 'a.Owner' }, fromMain, 'java').kind).toBe('ambiguous');
  });
});

// C#: a reading behind a nearer namespace or type the lookup stops at (`shadow`) binds nothing.
describe('resolver — C# shadowed readings', () => {
  const owners = { ownerOf: (f) => f.split('/')[1] };
  const mk = (st, reach) => makeResolver({ ownerIndex: owners, symbolTable: st, resolvePathToFile: () => undefined, reach });
  const table = () => {
    const st = new SymbolTable();
    st.declare('csharp', 'Models', 'src/global/Models.cs');
    st.declare('csharp', 'App.Models.Order', 'src/models/Order.cs');
    st.declare('csharp', 'App.Thing', 'src/thing/Thing.cs');
    st.declare('csharp', 'Program', 'src/lib/Program.cs');
    return st;
  };

  it('a hint is void when a shadow name is a namespace or a type of the repository, and binds when none is', () => {
    const r = mk(table());
    expect(r.classify({ kind: 'symbol', symbolKey: 'Models', shadow: ['App.Models'] }, 'src/c/C.cs', 'csharp')).toEqual({ kind: 'absent' });
    expect(r.classify({ kind: 'symbol', symbolKey: 'Models', shadow: ['App.Thing'] }, 'src/c/C.cs', 'csharp')).toEqual({ kind: 'absent' });
    expect(r.classify({ kind: 'symbol', symbolKey: 'Models', shadow: ['Web.Models'] }, 'src/c/C.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'global' });
    expect(r.resolve({ kind: 'symbol', symbolKey: 'Models', shadow: ['App.Models'] }, 'src/c/C.cs', 'csharp')).toBeUndefined();
    expect(r.resolveFile({ kind: 'symbol', symbolKey: 'Models', shadow: ['App.Models'] }, 'src/c/C.cs', 'csharp')).toBeUndefined();
  });

  it('a set member is void on its own shadow, the other members still count', () => {
    const r = mk(table());
    const set = [{ symbolKey: 'Models', shadow: ['App.Models'] }, { symbolKey: 'App.Thing' }];
    expect(r.classify({ kind: 'symbol', symbolKey: 'Models', set }, 'src/c/C.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'thing' });
  });

  it('a shadowed global Program is void under a reference graph too', () => {
    const reach = () => 'reachable';
    expect(mk(table(), reach).classify({ kind: 'symbol', symbolKey: 'Program', shadow: ['App.Thing'] }, 'src/c/C.cs', 'csharp')).toEqual({ kind: 'absent' });
    expect(mk(table(), reach).classify({ kind: 'symbol', symbolKey: 'Program', shadow: ['Web.Program'] }, 'src/c/C.cs', 'csharp')).toMatchObject({ kind: 'resolved', owner: 'lib' });
  });
});

// What a use comes to, beyond `classify`: `classifyUse` walks a use's candidates as the edge walk does and answers with what a consumer that judges the files itself needs. An ambiguous answer names its candidate files, sorted; `classify` answers exactly as before.
describe('resolver.classifyUse — an ambiguous answer names its candidate files', () => {
  const ownerOfPath = (f) => f.split('/').at(-2);
  const symbols = (...decls) => {
    const st = new SymbolTable();
    for (const [language, key, file] of decls) st.declare(language, key, file);
    return st;
  };
  const resolverOf = (st, resolvePathToFile = () => undefined, ownerOf = ownerOfPath) => makeResolver({ ownerIndex: { ownerOf }, symbolTable: st, resolvePathToFile });

  it('a Kotlin star import of a package two owners declare into names their files, and classify answers as before', () => {
    const r = resolverOf(symbols(['kotlin', 'com.acme.app.Order', 'k/other/Order.kt'], ['kotlin', 'com.acme.app.Clock', 'k/app/Clock.kt'], ['kotlin', 'com.acme.app.Tick', 'k/app/Tick.kt']));
    const star = { kind: 'symbol', symbolKey: 'com.acme.app.*' };
    expect(r.classify(star, 'k/use/Use.kt', 'kotlin')).toEqual({ kind: 'ambiguous' });
    expect(r.classifyUse([star], 'k/use/Use.kt', 'kotlin')).toEqual({ kind: 'ambiguous', candidates: ['k/app/Clock.kt', 'k/app/Tick.kt', 'k/other/Order.kt'] });
  });
  it('a JVM name declared by two owners names both files; a file whose declarations could not be read joins them', () => {
    const r = resolverOf(symbols(['java', 'com.a.Owner', 'b/b/Owner.java'], ['java', 'com.a.Owner', 'a/a/Owner.java']));
    expect(r.classifyUse([{ kind: 'symbol', symbolKey: 'com.a.Owner' }], 'c/c/Use.java', 'java')).toEqual({ kind: 'ambiguous', candidates: ['a/a/Owner.java', 'b/b/Owner.java'] });
    const marked = resolverOf(symbols(['kotlin', 'com.a.Owner', 'a/a/Owner.kt'], ['kotlin', 'com.a.*', 'z/z/Broken.kt']));
    expect(marked.classify({ kind: 'symbol', symbolKey: 'com.a.Owner' }, 'c/c/Use.kt', 'kotlin')).toEqual({ kind: 'ambiguous' });
    expect(marked.classifyUse([{ kind: 'symbol', symbolKey: 'com.a.Owner' }], 'c/c/Use.kt', 'kotlin')).toEqual({ kind: 'ambiguous', candidates: ['a/a/Owner.kt', 'z/z/Broken.kt'] });
  });
  it('a Java on-demand import the source roots do not hold, split between owners, names the package files', () => {
    const r = resolverOf(symbols(['java', 'com.acme.app.Order', 'm1/app/Order.java'], ['java', 'com.acme.app.Clock', 'm2/other/Clock.java']));
    expect(r.classifyUse([{ kind: 'path', specifier: 'com.acme.app', isPackage: true }], 'm3/use/Use.java', 'java')).toEqual({ kind: 'ambiguous', candidates: ['m1/app/Order.java', 'm2/other/Clock.java'] });
  });
  it('a C# partial type whose parts two owners declare names its parts, and an unmapped part counts as one', () => {
    const r = resolverOf(symbols(['csharp', 'Shop.Customer', 'src/people/Customer.cs'], ['csharp', 'Shop.Customer', 'src/generated/Customer.g.cs']));
    expect(r.classifyUse([{ kind: 'symbol', symbolKey: 'Shop.Customer' }], 'src/app/Uses.cs', 'csharp')).toEqual({ kind: 'ambiguous', candidates: ['src/generated/Customer.g.cs', 'src/people/Customer.cs'] });
    const unmapped = resolverOf(symbols(['csharp', 'Shop.Customer', 'src/people/Customer.cs'], ['csharp', 'Shop.Customer', 'gen/Customer.g.cs']), undefined, (f) => (f.startsWith('src/') ? ownerOfPath(f) : undefined));
    expect(unmapped.classifyUse([{ kind: 'symbol', symbolKey: 'Shop.Customer' }], 'src/app/Uses.cs', 'csharp')).toEqual({ kind: 'ambiguous', candidates: ['gen/Customer.g.cs', 'src/people/Customer.cs'] });
  });
  it('Ruby names the files of the namespace it stops at, and the files that may hand down a nested constant', () => {
    const anchored = resolverOf(symbols(['ruby', 'Shop', 'lib/shop/s.rb'], ['ruby', 'Shop::Billing', 'lib/shop/s.rb'], ['ruby', 'Shop::Billing', 'lib/shop/t.rb']));
    expect(anchored.classifyUse([{ kind: 'symbol', symbolKey: 'Shop::Billing::Invoice', rubyAnchor: 'Shop::Billing' }], 'lib/a/x.rb', 'ruby')).toEqual({ kind: 'ambiguous', candidates: ['lib/shop/s.rb', 'lib/shop/t.rb'] });
    const guarded = resolverOf(symbols(['ruby', 'Order', 'lib/models/order.rb'], ['ruby', 'Admin', 'lib/admin/o.rb'], ['ruby', 'Admin::Order', 'lib/admin/o.rb'], ['ruby', 'Shop::Order', 'lib/shop/o.rb']));
    expect(guarded.classifyUse([{ kind: 'symbol', symbolKey: 'Order', rubyInheritGuard: 'Order' }], 'lib/a/x.rb', 'ruby')).toEqual({ kind: 'ambiguous', candidates: ['lib/admin/o.rb', 'lib/models/order.rb', 'lib/shop/o.rb'] });
  });
  it('a Go package of the module whose files belong to two owners is ambiguous with its files, where classify answers absent', () => {
    const contents = new Map([['go.mod', 'module example.com/m\n'], ['service/a.go', 'package service'], ['service/b_gen.go', 'package service'], ['service/a_test.go', 'package service'], ['domain/order.go', 'package domain'], ['solo/x.go', 'package solo']]);
    const own = { 'service/a.go': 'app', 'service/b_gen.go': 'gen', 'service/a_test.go': 'app', 'domain/order.go': 'domain', 'solo/x.go': 'solo' };
    const ownerOf = (f) => own[f];
    const r = makeResolver({ ownerIndex: { ownerOf }, symbolTable: new SymbolTable(), resolvePathToFile: makeResolvePathToFile('/nonexistent', ownerOf, undefined, { files: listedFileView(contents.keys(), (p) => contents.get(p)) }) });
    const split = { kind: 'path', specifier: 'example.com/m/service', isPackage: true };
    expect(r.classify(split, 'domain/order.go', 'go')).toEqual({ kind: 'absent' });
    expect(r.classifyUse([split], 'domain/order.go', 'go')).toEqual({ kind: 'ambiguous', candidates: ['service/a.go', 'service/b_gen.go'] });
    // The edge walk passes a split package by, so a farther reading that binds is still the answer.
    expect(r.classifyUse([split, { kind: 'path', specifier: 'example.com/m/solo', isPackage: true }], 'domain/order.go', 'go')).toEqual({ kind: 'resolved', owner: 'solo', resolvedFile: 'solo/x.go' });
  });
  it('walks a use as the edge walk does: the first binding resolves, a nearer ambiguity ends the use', () => {
    const r = resolverOf(symbols(['csharp', 'App.A', 'src/a/A.cs'], ['csharp', 'Lib.A', 'src/x/A.cs'], ['csharp', 'Lib.A', 'src/y/A.cs']));
    expect(r.classifyUse([{ kind: 'symbol', symbolKey: 'App.Web.A' }, { kind: 'symbol', symbolKey: 'App.A' }], 'src/w/W.cs', 'csharp')).toEqual({ kind: 'resolved', owner: 'a', resolvedFile: 'src/a/A.cs' });
    expect(r.classifyUse([{ kind: 'symbol', symbolKey: 'Lib.A' }, { kind: 'symbol', symbolKey: 'App.A' }], 'src/w/W.cs', 'csharp')).toEqual({ kind: 'ambiguous', candidates: ['src/x/A.cs', 'src/y/A.cs'] });
    expect(r.classifyUse([], 'src/w/W.cs', 'csharp').kind).toBe('absent');
  });
});

// An absent answer of `classifyUse` says where the use points, where the readers can tell: `outside` (it leaves the repository), `unfollowed` (it names a place of the repository that binds no file) or `unowned` (it binds a file no owner maps); `classify` answers `{ kind: 'absent' }` as before.
describe('resolver.classifyUse — a use that binds no file says whether it leaves the repository', () => {
  const ownerOfPath = (f) => (f.startsWith('vendor/') ? undefined : f.split('/').at(-2));
  const resolverOf = (decls, resolvePathToFile = () => undefined) => {
    const st = new SymbolTable();
    for (const [language, key, file] of decls) st.declare(language, key, file);
    return makeResolver({ ownerIndex: { ownerOf: ownerOfPath }, symbolTable: st, resolvePathToFile });
  };
  const sym = (symbolKey, extra = {}) => ({ kind: 'symbol', symbolKey, ...extra });

  it('a file of the repository no owner maps is unowned, named, and the first such reading decides', () => {
    const r = resolverOf([['csharp', 'Gen.Thing', 'vendor/Thing.cs'], ['java', 'com.v.Lib', 'vendor/Lib.java']], (spec) => (spec === './v' ? 'vendor/v.ts' : undefined));
    expect(r.classify(sym('Gen.Thing'), 'src/a/A.cs', 'csharp')).toEqual({ kind: 'absent' });
    expect(r.classifyUse([sym('Gen.Thing'), sym('System.Thing')], 'src/a/A.cs', 'csharp')).toEqual({ kind: 'absent', reason: 'unowned', resolvedFile: 'vendor/Thing.cs' });
    expect(r.classifyUse([{ kind: 'path', specifier: './v' }], 'src/a/a.ts', 'typescript')).toEqual({ kind: 'absent', reason: 'unowned', resolvedFile: 'vendor/v.ts' });
    expect(r.classifyUse([sym('com.v.Lib')], 'src/a/A.kt', 'kotlin')).toEqual({ kind: 'absent', reason: 'unowned', resolvedFile: 'vendor/Lib.java' });
  });
  it('Java and Kotlin: a package the repository declares nothing in leaves it; a name of its own packages that binds nothing does not', () => {
    const r = resolverOf([['java', 'com.acme.app.Order', 'src/app/Order.java'], ['java', 'com.acme.app.Outer', 'src/app/Outer.java']]);
    const java = (hint) => r.classifyUse([hint], 'src/use/Use.java', 'java');
    expect(java({ kind: 'path', specifier: 'java.util.ArrayList' })).toEqual({ kind: 'absent', reason: 'outside' });
    expect(java({ kind: 'path', specifier: 'com.acme.app.Missing' })).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(java({ kind: 'path', specifier: 'com.acme.app.Outer.Missing' })).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(java({ kind: 'path', specifier: 'com.acme.app.gen', isPackage: true })).toEqual({ kind: 'absent', reason: 'outside' });
    expect(java({ kind: 'path', specifier: 'com.acme', isPackage: true })).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(java({ kind: 'path', specifier: 'Single' })).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(r.classifyUse([sym('kotlinx.coroutines.*')], 'src/use/Use.kt', 'kotlin')).toEqual({ kind: 'absent', reason: 'outside' });
    // A simple name of the file's own package: its readings read on, and a member type of a supertype the repository does not declare may be inherited from it.
    expect(r.classifyUse([sym('com.acme.app.Base+Missing', { samePackage: true }), sym('com.acme.app.Missing', { samePackage: true })], 'src/use/Use.java', 'java')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(r.classifyUse([sym('com.acme.app.Order+Missing', { samePackage: true }), sym('com.acme.app.Missing', { samePackage: true }), sym('java.lang.Missing')], 'src/use/Use.java', 'java')).toEqual({ kind: 'absent', reason: 'outside' });
  });
  it('Java and Kotlin: a member type inherited from a supertype outside the repository leaves it, unless the package may declare the name', () => {
    const r = resolverOf([['java', 'com.acme.app.Order', 'src/main/java/com/acme/app/Order.java']]);
    const use = (file, ...hints) => r.classifyUse(hints, file, file.endsWith('.kt') ? 'kotlin' : 'java');
    const main = 'src/main/java/com/acme/app/Tree.java';
    expect(use(main, sym('java.util.AbstractMap+Entry'), sym('com.acme.app.Entry', { samePackage: true }))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(use(main, sym('java.util.Map+Entry'), sym('java.io.Serializable+Entry'), sym('com.acme.app.Entry', { samePackage: true }))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(use('src/main/kotlin/com/acme/app/Tree.kt', sym('java.util.AbstractMap+Entry'), sym('com.acme.app.Entry', { samePackage: true }))).toEqual({ kind: 'absent', reason: 'outside' });
    // A supertype in a package of the repository may be a type of the repository no file declares (generated): its member types stay the repository's.
    expect(use(main, sym('com.acme.app.Base+Entry', { samePackage: true }), sym('com.acme.app.Entry', { samePackage: true }))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    // A supertype written as the source writes it, led by a type an import or the package resolves (`JsonAdapter.Factory`), names no package: it may be the repository's.
    expect(use(main, sym('JsonAdapter.Factory+Entry'), sym('com.acme.app.Entry', { samePackage: true }))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    // A farther reading that commits to the repository decides, as before: a starred package of the repository declares the name.
    const starred = resolverOf([['java', 'com.acme.app.Order', 'src/main/java/com/acme/app/Order.java'], ['java', 'com.acme.gen.Entry', 'src/main/java/com/acme/gen/Entry.java']]);
    expect(starred.classifyUse([sym('java.util.AbstractMap+Entry'), sym('com.acme.app.Entry', { samePackage: true, onDemand: ['com.acme.gen'] })], main, 'java')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    // Where the package declares the name, the answer is the one of the package's reading.
    const own = resolverOf([['java', 'com.acme.app.Entry', 'src/main/java/com/acme/app/Entry.java']]);
    expect(own.classifyUse([sym('java.util.AbstractMap+Entry'), sym('com.acme.app.Entry', { samePackage: true })], main, 'java')).toEqual({ kind: 'resolved', owner: 'app', resolvedFile: 'src/main/java/com/acme/app/Entry.java' });
    const unowned = resolverOf([['java', 'com.acme.app.Entry', 'vendor/com/acme/app/Entry.java']]);
    expect(unowned.classifyUse([sym('java.util.AbstractMap+Entry'), sym('com.acme.app.Entry', { samePackage: true })], main, 'java')).toEqual({ kind: 'absent', reason: 'unowned', resolvedFile: 'vendor/com/acme/app/Entry.java' });
    const testOnly = resolverOf([['java', 'com.acme.app.Entry', 'src/test/java/com/acme/app/Entry.java']]);
    expect(testOnly.classifyUse([sym('java.util.AbstractMap+Entry'), sym('com.acme.app.Entry', { samePackage: true })], main, 'java')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    const unread = resolverOf([['kotlin', 'com.acme.app.Order', 'src/main/kotlin/com/acme/app/Order.kt'], ['kotlin', 'com.acme.app.*', 'src/main/kotlin/com/acme/app/Broken.kt']]);
    expect(unread.classifyUse([sym('java.util.AbstractMap+Entry'), sym('com.acme.app.Entry', { samePackage: true })], 'src/main/kotlin/com/acme/app/Tree.kt', 'kotlin')).toEqual({ kind: 'absent', reason: 'unfollowed' });
  });
  it('C#: a name only a namespace from elsewhere can give leaves it; a name read in the repository\'s namespaces, or through an alias of one, does not', () => {
    const r = resolverOf([['csharp', 'Shop.Core.Order', 'src/core/Order.cs'], ['csharp', 'Shop.App.Use', 'src/app/Use.cs'], ['csharp', 'Microsoft.AspNetCore.Hosting.Boot', 'src/host/Boot.cs'], ['csharp', 'Shop.App.Ext', 'src/app/Ext.cs']]);
    const cs = (...hints) => r.classifyUse(hints, 'src/app/Use.cs', 'csharp');
    const levels = (written, ...more) => [sym(`Shop.App.Use+${written}`, { within: 'Shop.App.Use' }), sym(`Shop.App.${written}`), sym(`Shop.${written}`), sym(written), ...more];
    expect(cs(...levels('StringBuilder', sym('System.Text.StringBuilder', { set: [{ symbolKey: 'System.Text.StringBuilder' }] })))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(cs(...levels('Missing'))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(cs(...levels('Missing', sym('Shop.Core.Missing', { set: [{ symbolKey: 'Shop.Core.Missing' }] })))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(cs(...levels('Shop.Core.Gone', sym('System.Text.Shop.Core.Gone', { nestedOnly: true, set: [{ symbolKey: 'System.Text.Shop.Core.Gone', nestedOnly: true }] })))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(cs(...levels('System.Console'))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(cs(...levels('Microsoft.Extensions.Logging.ILogger'))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(cs(sym('Shop.App.L.Gone'), sym('Shop.Core.Gone', { set: [{ symbolKey: 'Shop.Core.Gone' }, { symbolKey: 'L.Gone' }] }), sym('L.Gone'))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(cs(sym('Shop.App.Lib.Thing'), sym('Other.Lib.Thing', { set: [{ symbolKey: 'Other.Lib.Thing' }, { symbolKey: 'Lib.Thing' }] }), sym('Lib.Thing'))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(cs(sym('Shop.App.Where()'), sym('Where()'), sym('System.Linq.Where()'))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(cs(sym('Shop.App.Ext#Shout()'), sym('Ext#Shout()'))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(cs(sym('Shop.App.Lib#Shout()'), sym('Lib#Shout()'))).toEqual({ kind: 'absent', reason: 'outside' });
    // A nearer name of the repository the lookup stops at commits the use to the repository.
    expect(cs(sym('System.Text.Encoder', { shadow: ['Shop.Core'] }))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    // An attribute: its written and suffixed readings, each a group of its own.
    const attribute = (written, suffixed) => sym(written[0].symbolKey, { attribute: { written, ...(suffixed === undefined ? {} : { suffixed }) } });
    expect(cs(attribute([sym('Shop.App.Serializable'), sym('Serializable')], [sym('Shop.App.SerializableAttribute'), sym('SerializableAttribute'), sym('System.SerializableAttribute')]))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(cs(attribute([sym('Shop.App.MineAttribute'), sym('MineAttribute')]))).toEqual({ kind: 'absent', reason: 'unfollowed' });
  });
  it('says nothing where the readers cannot tell, and nothing for a path when the path function cannot explain', () => {
    const r = resolverOf([['php', 'Shop', 'lib/shop/s.php']]);
    expect(r.classifyUse([sym('Missing')], 'lib/a/x.php', 'php')).toEqual({ kind: 'absent' });
    expect(r.classifyUse([{ kind: 'path', specifier: 'react' }], 'src/a/a.ts', 'typescript')).toEqual({ kind: 'absent' });
    const explaining = Object.assign(() => undefined, { explainMiss: (spec) => (spec === 'react' ? 'outside' : undefined) });
    const told = resolverOf([], explaining);
    expect(told.classifyUse([{ kind: 'path', specifier: 'react' }], 'src/a/a.ts', 'typescript')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(told.classifyUse([{ kind: 'path', specifier: 'x.h' }], 'src/a/a.c', 'c')).toEqual({ kind: 'absent' });
  });
});

// C and C++: an include that binds no file leaves the repository when it is an angle include of a header no searched place of the repository holds, and names a place of the repository otherwise. Ruby: a require_relative with no file names a file of the repository; a constant leaves it when the repository declares nothing at its root, as the edge walk reads it.
describe('resolver.classifyUse — C, C++ and Ruby say whether a use leaves the repository', () => {
  const resolverFor = (contents, decls = []) => {
    const ownerOf = (f) => (contents.has(f) ? f.split('/').slice(0, -1).join('/') || '.' : undefined);
    const st = new SymbolTable();
    for (const [key, file] of decls) st.declare('ruby', key, file);
    return makeResolver({ ownerIndex: { ownerOf }, symbolTable: st, resolvePathToFile: makeResolvePathToFile('/nonexistent', ownerOf, undefined, { files: listedFileView(contents.keys(), (p) => contents.get(p)) }) });
  };
  const include = (r, specifier, from, language = 'c') => r.classifyUse([{ kind: 'path', specifier }], from, language);
  const sym = (symbolKey, extra = {}) => ({ kind: 'symbol', symbolKey, ...extra });

  it('C and C++ without a compilation database: an angle include of a system header leaves the repository, a quoted include with no file does not', () => {
    const r = resolverFor(new Map([['src/a.c', ''], ['src/a.cpp', ''], ['src/b.h', ''], ['hiredis.h', ''], ['adapters/ae.h', ''], ['lib/x/y.h', ''], ['include/x/y.h', ''], ['include/k/v.h', '']]));
    expect(include(r, '<stdio.h>', 'src/a.c')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(include(r, 'missing.h', 'src/a.c')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(include(r, '<vector>', 'src/a.cpp', 'cpp')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(include(r, 'missing.hpp', 'src/a.cpp', 'cpp')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(include(r, 'b.h', 'src/a.c')).toEqual({ kind: 'resolved', owner: 'src', resolvedFile: 'src/b.h' });
    // An angle include of a header the repository holds where a build's -I list would name it: beside the includer or under a probe root.
    expect(include(r, '<b.h>', 'src/a.c')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(include(r, '<hiredis.h>', 'src/a.c')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(include(r, '<k/v.h>', 'src/a.c')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    // A header that includes its own name wraps the library's header of that name.
    expect(include(r, '<ae.h>', 'adapters/ae.h')).toEqual({ kind: 'absent', reason: 'outside' });
    // A quoted name the probe finds under two roots binds neither: the files it could name, which the edge walk passes by.
    const split = resolverFor(new Map([['src/a.c', ''], ['k/v.h', ''], ['include/k/v.h', ''], ['solo/s.h', '']]));
    expect(include(split, 'k/v.h', 'src/a.c')).toEqual({ kind: 'ambiguous', candidates: ['include/k/v.h', 'k/v.h'] });
    expect(split.classify({ kind: 'path', specifier: 'k/v.h' }, 'src/a.c', 'c')).toEqual({ kind: 'absent' });
    expect(split.classifyUse([{ kind: 'path', specifier: 'k/v.h' }, { kind: 'path', specifier: 'solo/s.h' }], 'src/a.c', 'c')).toEqual({ kind: 'resolved', owner: 'solo', resolvedFile: 'solo/s.h' });
    // A name that leaves the repository: absolute, or climbing past its root.
    expect(include(r, '/usr/include/zlib.h', 'src/a.c')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(include(r, '../../zlib.h', 'src/a.c')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(include(r, '../missing.h', 'src/a.c')).toEqual({ kind: 'absent', reason: 'unfollowed' });
  });
  it('C and C++ with a compilation database: an angle include binds the -I roots only, so a header outside them leaves the repository', () => {
    const db = JSON.stringify([{ directory: '/nonexistent', file: 'src/a.c', arguments: ['cc', '-Ipub', '-Iinc', '-c', 'src/a.c'] }]);
    const r = resolverFor(new Map([['compile_commands.json', db], ['src/a.c', ''], ['hiredis.h', ''], ['pub/p.h', ''], ['inc/p.h', ''], ['pub/q.h', '']]));
    expect(include(r, '<pub/q.h>', 'src/a.c')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(include(r, '<hiredis.h>', 'src/a.c')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(include(r, '<q.h>', 'src/a.c')).toEqual({ kind: 'resolved', owner: 'pub', resolvedFile: 'pub/q.h' });
    expect(include(r, '<p.h>', 'src/a.c')).toEqual({ kind: 'ambiguous', candidates: ['inc/p.h', 'pub/p.h'] });
    expect(include(r, 'gone.h', 'src/a.c')).toEqual({ kind: 'absent', reason: 'unfollowed' });
  });
  it('an excluded header names a place of the repository: unfollowed, never outside', () => {
    const contents = new Map([['src/a.c', ''], ['include/k/v.h', ''], ['include/gen/g.h', '']]);
    const ownerOf = (f) => (contents.has(f) ? f.split('/').slice(0, -1).join('/') : undefined);
    const isExcluded = (f) => f.startsWith('include/gen/');
    const r = makeResolver({ ownerIndex: { ownerOf }, symbolTable: new SymbolTable(), resolvePathToFile: makeResolvePathToFile('/nonexistent', ownerOf, isExcluded, { files: listedFileView(contents.keys(), (p) => contents.get(p)) }) });
    expect(r.classifyUse([{ kind: 'path', specifier: 'gen/g.h' }], 'src/a.c', 'c')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(r.classifyUse([{ kind: 'path', specifier: '<gen/g.h>' }], 'src/a.c', 'c')).toEqual({ kind: 'absent', reason: 'unfollowed' });
  });
  it('Ruby: a require_relative with no file names a file of the repository, unless its path climbs past the root', () => {
    const r = resolverFor(new Map([['lib/a.rb', ''], ['lib/b.rb', '']]));
    const req = (specifier) => r.classifyUse([{ kind: 'path', specifier }], 'lib/a.rb', 'ruby');
    expect(req('./missing')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(req('b')).toEqual({ kind: 'resolved', owner: 'lib', resolvedFile: 'lib/b.rb' });
    expect(req('../../outside.rb')).toEqual({ kind: 'absent', reason: 'outside' });
  });
  it('Ruby: a plain require binds the file on the repository\'s load path, and leaves the repository where no root holds it', () => {
    const r = resolverFor(new Map([['app/a.rb', ''], ['lib/shop/cart.rb', ''], ['lib/x/y.rb', ''], ['gems/c/c.gemspec', ''], ['gems/c/lib/x/y.rb', '']]));
    const req = (specifier) => r.classifyUse([{ kind: 'path', specifier, callForm: 'require' }], 'app/a.rb', 'ruby');
    expect(req('shop/cart')).toEqual({ kind: 'resolved', owner: 'lib/shop', resolvedFile: 'lib/shop/cart.rb' });
    expect(req('json')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(req('x/y')).toEqual({ kind: 'ambiguous', candidates: ['gems/c/lib/x/y.rb', 'lib/x/y.rb'] });
  });
  it('Ruby: a constant leaves the repository when nothing of the repository is at its root, and is the repository\'s when its root or an inheritable nested constant is', () => {
    const r = resolverFor(new Map([['lib/shop.rb', '']]), [['Shop', 'lib/shop.rb'], ['Shop::Cart', 'lib/shop.rb'], ['Shop::Cart::Line', 'lib/shop.rb'], ['Rackup::Handler', 'lib/shop.rb']]);
    const use = (...candidates) => r.classifyUse(candidates, 'lib/a.rb', 'ruby');
    expect(use(sym('JSON'))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(use(sym('Nokogiri::XML'))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(use(sym('Shop::Missing'))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(use(sym('Shop::Cart::Gone'))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    // Read in the namespaces around the reference first, then as written.
    expect(use(sym('Shop::JSON'), sym('JSON', { rubyInheritGuard: 'JSON' }))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(use(sym('Shop::Cart::Gone::X', { rubyAnchor: 'Shop::Cart::Gone' }), sym('Shop::Gone::X', { rubyAnchor: 'Shop::Gone' }), sym('Gone::X', { rubyInheritGuard: 'Gone' }))).toEqual({ kind: 'absent', reason: 'outside' });
    // A constant some namespace of the repository nests may be inherited by the reference.
    expect(use(sym('Shop::Cart::Line'), sym('Line', { rubyInheritGuard: 'Line' }))).toEqual({ kind: 'resolved', owner: 'lib', resolvedFile: 'lib/shop.rb' });
    expect(use(sym('Other::Line'), sym('Line', { rubyInheritGuard: 'Line' }))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    // A core class, a framework namespace and a compact reopening of a namespace the repository does not declare leave it, as the edge walk reads them.
    expect(use(sym('String'))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(use(sym('ActiveRecord::Base'))).toEqual({ kind: 'absent', reason: 'outside' });
    expect(use(sym('Rackup::Handler'))).toEqual({ kind: 'absent', reason: 'outside' });
    // Inside the framework's own repository its namespace is the repository's: the edge walk binds nothing there, and the answer says the readers could not follow it. A core class stays Ruby's, whatever the repository reopens.
    const rack = resolverFor(new Map([['lib/rack.rb', '']]), [['Rack', 'lib/rack.rb'], ['Rack::Utils', 'lib/rack/utils.rb'], ['String', 'lib/core_ext/string.rb']]);
    const inRack = (...candidates) => rack.classifyUse(candidates, 'lib/rack/content_length.rb', 'ruby');
    expect(inRack(sym('Rack::Utils'))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(inRack(sym('Rack::Gone'))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(inRack(sym('Rack'))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(inRack(sym('Rack::ContentLength::Utils'), sym('Rack::Utils'), sym('Utils', { rubyInheritGuard: 'Utils' }))).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(inRack(sym('String'))).toEqual({ kind: 'absent', reason: 'outside' });
    // An application that only reopens a framework's namespace (Rails' generated test_helper.rb) is not that framework: no file its require name loads declares it.
    const app = resolverFor(new Map([['test/test_helper.rb', ''], ['app/models/user.rb', '']]), [['ActiveSupport', 'test/test_helper.rb'], ['ActiveSupport::TestCase', 'test/test_helper.rb']]);
    expect(app.classifyUse([sym('ActiveSupport::Concern')], 'app/models/user.rb', 'ruby')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(app.classifyUse([sym('ActiveSupport::TestCase')], 'test/models/user_test.rb', 'ruby')).toEqual({ kind: 'absent', reason: 'outside' });
    // RSpec's require name is its lowercase, not its underscore.
    const rspec = resolverFor(new Map([['lib/rspec.rb', '']]), [['RSpec', 'lib/rspec.rb']]);
    expect(rspec.classifyUse([sym('RSpec::Core')], 'lib/rspec/core.rb', 'ruby')).toEqual({ kind: 'absent', reason: 'unfollowed' });
  });
  it('Ruby: a constant under a framework namespace is the repository\'s where the file some prefix of its name requires declares that prefix', () => {
    // A gem under a framework namespace (rack-attack): no lib/rack.rb, but lib/rack/attack.rb declares Rack::Attack.
    const gem = resolverFor(new Map([['lib/rack/attack.rb', ''], ['lib/rack/attack/throttle.rb', ''], ['spec/attack_spec.rb', '']]), [['Rack', 'lib/rack/attack.rb'], ['Rack::Attack', 'lib/rack/attack.rb'], ['Rack', 'lib/rack/attack/throttle.rb'], ['Rack::Attack', 'lib/rack/attack/throttle.rb'], ['Rack::Attack::Throttle', 'lib/rack/attack/throttle.rb']]);
    const inGem = (key) => gem.classifyUse([sym(key)], 'spec/attack_spec.rb', 'ruby');
    expect(inGem('Rack::Attack')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(inGem('Rack::Attack::Throttle')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(inGem('Rack::Attack::Gone')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(inGem('Rack::Request')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(inGem('Rack')).toEqual({ kind: 'absent', reason: 'outside' });
    // A framework whose entry file only requires others (sinatra): lib/sinatra.rb declares nothing, lib/sinatra/base.rb declares Sinatra::Base.
    const entry = resolverFor(new Map([['lib/sinatra.rb', ''], ['lib/sinatra/base.rb', ''], ['test/app_test.rb', '']]), [['Sinatra', 'lib/sinatra/base.rb'], ['Sinatra::Base', 'lib/sinatra/base.rb']]);
    expect(entry.classifyUse([sym('Sinatra::Base')], 'test/app_test.rb', 'ruby')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(entry.classifyUse([sym('Sinatra::Base::Gone')], 'lib/sinatra/main.rb', 'ruby')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    // A framework with no root file (rspec-core): no lib/rspec.rb; the namespace is lowercased, every later name underscored.
    const core = resolverFor(new Map([['lib/rspec/core.rb', ''], ['lib/rspec/core/rake_task.rb', ''], ['Rakefile', '']]), [['RSpec', 'lib/rspec/core.rb'], ['RSpec::Core', 'lib/rspec/core.rb'], ['RSpec', 'lib/rspec/core/rake_task.rb'], ['RSpec::Core', 'lib/rspec/core/rake_task.rb'], ['RSpec::Core::RakeTask', 'lib/rspec/core/rake_task.rb']]);
    expect(core.classifyUse([sym('RSpec::Core::RakeTask')], 'Rakefile', 'ruby')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(core.classifyUse([sym('RSpec::Core::Gone')], 'Rakefile', 'ruby')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(core.classifyUse([sym('RSpec::Mocks')], 'Rakefile', 'ruby')).toEqual({ kind: 'absent', reason: 'outside' });
    const task = resolverFor(new Map([['lib/rspec/core/rake_task.rb', ''], ['Rakefile', '']]), [['RSpec', 'lib/rspec/core/rake_task.rb'], ['RSpec::Core', 'lib/rspec/core/rake_task.rb'], ['RSpec::Core::RakeTask', 'lib/rspec/core/rake_task.rb']]);
    expect(task.classifyUse([sym('RSpec::Core::RakeTask')], 'Rakefile', 'ruby')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(task.classifyUse([sym('RSpec::Core::Gone')], 'Rakefile', 'ruby')).toEqual({ kind: 'absent', reason: 'outside' });
    // A gem's own require name joins the names with a hyphen (rspec-rails: lib/rspec-rails.rb declares RSpec::Rails, lib/rspec/rails.rb only requires).
    const rails = resolverFor(new Map([['lib/rspec-rails.rb', ''], ['lib/rspec/rails.rb', ''], ['lib/rspec/rails/example/rails_example_group.rb', '']]), [['RSpec', 'lib/rspec-rails.rb'], ['RSpec::Rails', 'lib/rspec-rails.rb'], ['RSpec', 'lib/rspec/rails/example/rails_example_group.rb'], ['RSpec::Rails', 'lib/rspec/rails/example/rails_example_group.rb'], ['RSpec::Rails::RailsExampleGroup', 'lib/rspec/rails/example/rails_example_group.rb']]);
    expect(rails.classifyUse([sym('RSpec::Rails::RailsExampleGroup')], 'lib/rspec/rails/example/view_example_group.rb', 'ruby')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(rails.classifyUse([sym('RSpec::Core::ExampleGroup')], 'lib/rspec/rails/example/view_example_group.rb', 'ruby')).toEqual({ kind: 'absent', reason: 'outside' });
    // An application's reopenings have no such file: a reopening in test/test_helper.rb or config/initializers, or a compact one of a nested name, leaves every prefix without the file its require name loads.
    const app = resolverFor(new Map([['test/test_helper.rb', ''], ['config/initializers/ar.rb', ''], ['lib/active_record/base_ext.rb', ''], ['app/models/user.rb', '']]), [['ActiveSupport', 'test/test_helper.rb'], ['ActiveSupport::TestCase', 'test/test_helper.rb'], ['ActiveRecord', 'config/initializers/ar.rb'], ['ActiveRecord::Base', 'config/initializers/ar.rb'], ['ActiveRecord::Base', 'lib/active_record/base_ext.rb']]);
    for (const key of ['ActiveSupport::TestCase', 'ActiveSupport::Concern', 'ActiveRecord::Base', 'ActiveRecord::Base::Gone', 'ActiveRecord']) expect(app.classifyUse([sym(key)], 'test/models/user_test.rb', 'ruby')).toEqual({ kind: 'absent', reason: 'outside' });
  });
});

// A Python name imported from a relative module that is no module itself (`from ..data.m import x`, `from ..data import x`) binds that module's file, as the absolute form (`from pkg.data.m import x`) does.
describe('resolver.classifyUse — a Python name imported from a relative module', () => {
  const contents = new Map([['src/pkg/__init__.py', ''], ['src/pkg/data/__init__.py', ''], ['src/pkg/data/m.py', 'x = 1'], ['src/pkg/ui/__init__.py', ''], ['src/pkg/ui/a.py', '']]);
  const ownerOf = (f) => (contents.has(f) ? f.split('/').at(-2) : undefined);
  const r = makeResolver({ ownerIndex: { ownerOf }, symbolTable: new SymbolTable(), resolvePathToFile: makeResolvePathToFile('/nonexistent', ownerOf, undefined, { files: listedFileView(contents.keys(), (p) => contents.get(p)) }) });
  const use = (specifier) => r.classifyUse([{ kind: 'path', specifier }], 'src/pkg/ui/a.py', 'python');

  it('binds the module or the package\'s __init__.py, the file the absolute form binds', () => {
    expect(use('..data.m.x')).toEqual({ kind: 'resolved', owner: 'data', resolvedFile: 'src/pkg/data/m.py' });
    expect(use('pkg.data.m.x')).toEqual({ kind: 'resolved', owner: 'data', resolvedFile: 'src/pkg/data/m.py' });
    expect(use('..data.x')).toEqual({ kind: 'resolved', owner: 'data', resolvedFile: 'src/pkg/data/__init__.py' });
    expect(use('pkg.data.x')).toEqual({ kind: 'resolved', owner: 'data', resolvedFile: 'src/pkg/data/__init__.py' });
    expect(r.classify({ kind: 'path', specifier: '..data.m.x' }, 'src/pkg/ui/a.py', 'python')).toEqual({ kind: 'resolved', owner: 'data', resolvedFile: 'src/pkg/data/m.py' });
  });
  it('a relative path that binds no file stays unfollowed', () => {
    expect(use('..data.gone.x')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(use('..gone.x')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(use('.missing')).toEqual({ kind: 'absent', reason: 'unfollowed' });
  });
});

// A Python package under a source root that only the project's configuration names (`[tool.setuptools.packages.find] where = ["lib"]`, a setup.cfg `package_dir`) has its absolute imports answered from that root.
describe('resolver.classifyUse — a Python source root named by configuration', () => {
  const resolverOf = (files) => {
    const contents = new Map(Object.entries(files));
    const ownerOf = (f) => (f.endsWith('.py') && contents.has(f) ? f.split('/').at(-2) : undefined);
    return makeResolver({ ownerIndex: { ownerOf }, symbolTable: new SymbolTable(), resolvePathToFile: makeResolvePathToFile('/nonexistent', ownerOf, undefined, { files: listedFileView(contents.keys(), (p) => contents.get(p)) }) });
  };
  const layout = (prefix) => ({ [`${prefix}/pkg/__init__.py`]: '', [`${prefix}/pkg/data/__init__.py`]: '', [`${prefix}/pkg/data/d.py`]: 'x = 1', [`${prefix}/pkg/ui/__init__.py`]: '', [`${prefix}/pkg/ui/a.py`]: '' });
  const uses = (r, prefix) => ['pkg.data.d', 'pkg.data.d.x', '..data.d'].map((specifier) => r.classifyUse([{ kind: 'path', specifier }], `${prefix}/pkg/ui/a.py`, 'python'));
  const resolved = (file) => ({ kind: 'resolved', owner: 'data', resolvedFile: file });

  it('a pyproject.toml naming where = ["lib"] and a setup.cfg mapping package_dir to lib resolve the package in lib/', () => {
    const pyproject = resolverOf({ 'pyproject.toml': '[project]\nname = "x"\n\n[tool.setuptools.packages.find]\nwhere = ["lib"]\n', ...layout('lib') });
    expect(uses(pyproject, 'lib')).toEqual([resolved('lib/pkg/data/d.py'), resolved('lib/pkg/data/d.py'), resolved('lib/pkg/data/d.py')]);
    const cfg = resolverOf({ 'setup.cfg': '[metadata]\nname = x\n\n[options]\npackage_dir =\n    = lib\n', ...layout('lib') });
    expect(uses(cfg, 'lib')).toEqual([resolved('lib/pkg/data/d.py'), resolved('lib/pkg/data/d.py'), resolved('lib/pkg/data/d.py')]);
    expect(pyproject.classify({ kind: 'path', specifier: 'pkg.data.d' }, 'lib/pkg/ui/a.py', 'python')).toEqual(resolved('lib/pkg/data/d.py'));
  });
  it('the same tree under src/ answers as it did, and without the key the package in lib/ stays outside', () => {
    const src = resolverOf({ 'pyproject.toml': '[project]\nname = "x"\n', ...layout('src') });
    expect(uses(src, 'src')).toEqual([resolved('src/pkg/data/d.py'), resolved('src/pkg/data/d.py'), resolved('src/pkg/data/d.py')]);
    const plain = resolverOf({ 'pyproject.toml': '[project]\nname = "x"\n', ...layout('lib') });
    expect(uses(plain, 'lib').slice(0, 2)).toEqual([{ kind: 'absent', reason: 'outside' }, { kind: 'absent', reason: 'outside' }]);
  });
});

// A Python module two source roots hold, and a PHP class two PSR-4 directories map, bind no file; `classifyUse` answers them ambiguous with both files, sorted, where `classify` and the edges answer as before.
describe('resolver.classifyUse — a Python module or a PHP class that several roots answer', () => {
  const resolverOf = (files, ownerOf) => {
    const contents = new Map(Object.entries(files));
    return makeResolver({ ownerIndex: { ownerOf }, symbolTable: new SymbolTable(), resolvePathToFile: makeResolvePathToFile('/nonexistent', ownerOf, undefined, { files: listedFileView(contents.keys(), (p) => contents.get(p)) }) });
  };
  const byDir = (f) => (/\.(py|php)$/.test(f) ? f.split('/').at(-2) : undefined);

  it('Python: a module under two project roots', () => {
    const r = resolverOf({ 'b/pyproject.toml': '', 'b/src/shared/__init__.py': '', 'b/src/shared/util.py': '', 'a/pyproject.toml': '', 'a/src/shared/__init__.py': '', 'a/src/shared/util.py': '', 'c/app/main.py': '', 'c/app/solo.py': '' }, byDir);
    const hint = { kind: 'path', specifier: 'shared.util' };
    expect(r.classifyUse([hint], 'c/app/main.py', 'python')).toEqual({ kind: 'ambiguous', candidates: ['a/src/shared/util.py', 'b/src/shared/util.py'] });
    expect(r.classify(hint, 'c/app/main.py', 'python')).toEqual({ kind: 'absent' });
    expect(r.resolve(hint, 'c/app/main.py', 'python')).toBeUndefined();
    // A name of a module two roots hold falls back to the module, ambiguous the same way; a farther reading that binds still answers.
    expect(r.classifyUse([{ kind: 'path', specifier: 'shared.util.run' }], 'c/app/main.py', 'python')).toEqual({ kind: 'ambiguous', candidates: ['a/src/shared/util.py', 'b/src/shared/util.py'] });
    expect(r.classifyUse([hint, { kind: 'path', specifier: '.solo' }], 'c/app/main.py', 'python')).toEqual({ kind: 'resolved', owner: 'app', resolvedFile: 'c/app/solo.py' });
    // An excluded copy leaves one file, which binds as before.
    const excluded = makeResolver({ ownerIndex: { ownerOf: byDir }, symbolTable: new SymbolTable(), resolvePathToFile: makeResolvePathToFile('/nonexistent', byDir, (p) => p.startsWith('b/'), { files: listedFileView(['a/pyproject.toml', 'a/src/shared/__init__.py', 'a/src/shared/util.py', 'b/pyproject.toml', 'b/src/shared/util.py', 'c/app/main.py'], () => '') }) });
    expect(excluded.classifyUse([hint], 'c/app/main.py', 'python')).toEqual({ kind: 'resolved', owner: 'shared', resolvedFile: 'a/src/shared/util.py' });
  });
  it('PHP: a class two PSR-4 directories of one prefix map, in the nearest map and in the repository\'s union', () => {
    const near = resolverOf({ 'composer.json': '{ "autoload": { "psr-4": { "App\\\\": ["src/", "lib/"] } } }', 'src/Pay/G.php': '<?php', 'lib/Pay/G.php': '<?php', 'src/Order/Handler.php': '<?php' }, byDir);
    const hint = { kind: 'path', specifier: 'App\\Pay\\G' };
    expect(near.classifyUse([hint], 'src/Order/Handler.php', 'php')).toEqual({ kind: 'ambiguous', candidates: ['lib/Pay/G.php', 'src/Pay/G.php'] });
    expect(near.classify(hint, 'src/Order/Handler.php', 'php')).toEqual({ kind: 'absent' });
    expect(near.classifyUse([{ kind: 'path', specifier: 'App\\Pay\\Gone' }], 'src/Order/Handler.php', 'php')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    const union = resolverOf({ 'p1/composer.json': '{ "autoload": { "psr-4": { "Lib\\\\": "src/" } } }', 'p1/src/Thing.php': '<?php', 'p2/composer.json': '{ "autoload": { "psr-4": { "Lib\\\\": "src/" } } }', 'p2/src/Thing.php': '<?php', 'app/composer.json': '{ "autoload": { "psr-4": { "App\\\\": "src/" } } }', 'app/src/Use.php': '<?php' }, (f) => f.split('/')[0]);
    expect(union.classifyUse([{ kind: 'path', specifier: 'Lib\\Thing' }], 'app/src/Use.php', 'php')).toEqual({ kind: 'ambiguous', candidates: ['p1/src/Thing.php', 'p2/src/Thing.php'] });
  });
});

// A Go module of the repository that the importing file's go.mod reaches only through `replace` with a relative directory binds there, as the toolchain loads it; a replacement by a version, by a directory outside the repository or by a directory whose go.mod declares another module stays outside.
describe('resolver.classifyUse — a Go module wired with replace', () => {
  const resolverOf = (files) => {
    const contents = new Map(Object.entries(files));
    const ownerOf = (f) => (f.endsWith('.go') && contents.has(f) ? f.split('/').at(-2) : undefined);
    return makeResolver({ ownerIndex: { ownerOf }, symbolTable: new SymbolTable(), resolvePathToFile: makeResolvePathToFile('/nonexistent', ownerOf, undefined, { files: listedFileView(contents.keys(), (p) => contents.get(p)) }) });
  };
  const use = (r, specifier) => r.classifyUse([{ kind: 'path', specifier, isPackage: true }], 'ui/a.go', 'go');
  const data = { 'data/go.mod': 'module example.com/data\n', 'data/d.go': 'package data', 'data/sub/s.go': 'package sub', 'ui/a.go': 'package ui' };

  it('a replace to a sibling directory whose go.mod declares the module resolves into it, with no go.work', () => {
    for (const replace of ['replace example.com/data => ../data', 'replace example.com/data v0.0.0 => "../data/" // local', 'replace (\n\texample.com/data => ../data\n)']) {
      const r = resolverOf({ ...data, 'ui/go.mod': `module example.com/ui\n\nrequire example.com/data v0.0.0\n\n${replace}\n` });
      expect(use(r, 'example.com/data'), replace).toEqual({ kind: 'resolved', owner: 'data', resolvedFile: 'data/d.go' });
      expect(use(r, 'example.com/data/sub'), replace).toEqual({ kind: 'resolved', owner: 'sub', resolvedFile: 'data/sub/s.go' });
      expect(use(r, 'example.com/data/gone'), replace).toEqual({ kind: 'absent', reason: 'unfollowed' });
      expect(r.classify({ kind: 'path', specifier: 'example.com/data', isPackage: true }, 'ui/a.go', 'go')).toEqual({ kind: 'resolved', owner: 'data', resolvedFile: 'data/d.go' });
    }
  });
  it('a replace by a version, by a directory outside the repository, by one with no go.mod or another module stays outside', () => {
    for (const replace of ['replace example.com/data => example.com/fork v1.0.0', 'replace example.com/data => ../../data', 'replace example.com/data => /abs/data', 'replace example.com/data => ../other', 'replace example.com/data => ../plain', 'replace example.com/data => ../data extra']) {
      const r = resolverOf({ ...data, 'other/go.mod': 'module example.com/other\n', 'other/o.go': 'package other', 'plain/p.go': 'package plain', 'ui/go.mod': `module example.com/ui\n\n${replace}\n` });
      expect(use(r, 'example.com/data'), replace).toEqual({ kind: 'absent', reason: 'outside' });
    }
  });
  it('a replace with a version on its left applies only when the go.mod requires the module at that version', () => {
    const at = (requires, replace) => use(resolverOf({ ...data, 'ui/go.mod': `module example.com/ui\n\n${requires}\n\n${replace}\n` }), 'example.com/data');
    expect(at('require example.com/data v1.0.0', 'replace example.com/data v1.0.0 => ../data')).toEqual({ kind: 'resolved', owner: 'data', resolvedFile: 'data/d.go' });
    expect(at('require (\n\texample.com/data v1.0.0 // indirect\n)', 'replace example.com/data v1.0.0 => ../data')).toEqual({ kind: 'resolved', owner: 'data', resolvedFile: 'data/d.go' });
    expect(at('require example.com/data v1.2.0', 'replace example.com/data v1.0.0 => ../data')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(at('', 'replace example.com/data v1.0.0 => ../data')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(at('require example.com/data v1.2.0', 'replace example.com/data => ../data')).toEqual({ kind: 'resolved', owner: 'data', resolvedFile: 'data/d.go' });
  });
  it('a replace that names the repository root or a module above, in any spelling, keeps the edge the ancestor walk gives', () => {
    const tools = { 'go.mod': 'module golang.org/x/tools\n', 'go/packages/p.go': 'package packages' };
    for (const [dir, file, replace] of [['gopls', 'gopls/main.go', '../'], ['gopls', 'gopls/main.go', '..'], ['x/gopls', 'x/gopls/main.go', '../../'], ['x/gopls', 'x/gopls/main.go', '../..'], ['x/gopls', 'x/gopls/main.go', './../../']]) {
      const r = resolverOf({ ...tools, [`${dir}/go.mod`]: `module golang.org/x/tools/gopls\n\nrequire golang.org/x/tools v0.30.0\n\nreplace golang.org/x/tools => ${replace}\n`, [file]: 'package main' });
      expect(r.classifyUse([{ kind: 'path', specifier: 'golang.org/x/tools/go/packages', isPackage: true }], file, 'go'), replace).toEqual({ kind: 'resolved', owner: 'packages', resolvedFile: 'go/packages/p.go' });
    }
  });
  it('only the importing file\'s own go.mod replaces: a replace in another module\'s go.mod reaches nothing here', () => {
    const r = resolverOf({ ...data, 'ui/go.mod': 'module example.com/ui\n', 'tool/go.mod': 'module example.com/tool\n\nreplace example.com/data => ../data\n', 'tool/t.go': 'package tool' });
    expect(use(r, 'example.com/data')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(r.classifyUse([{ kind: 'path', specifier: 'example.com/data', isPackage: true }], 'tool/t.go', 'go')).toEqual({ kind: 'resolved', owner: 'data', resolvedFile: 'data/d.go' });
  });
});

// Java reads a simple name of java.lang through the implicit on-demand import of java.lang (JLS §7.3), after the file's own package: its use leaves the repository, where a simple name of the package that no file declares was not followed.
describe('resolver.classifyUse — a simple Java name of java.lang leaves the repository', () => {
  it('tells String from a name of the package that binds nothing, and binds the repository\'s own java.lang where it has one', () => {
    const st = new SymbolTable();
    st.declare('java', 'com.a.Order', 'src/a/Order.java');
    const r = makeResolver({ ownerIndex: { ownerOf: (f) => f.split('/').at(-2) }, symbolTable: st, resolvePathToFile: () => undefined });
    const group = (name) => [{ kind: 'symbol', symbolKey: `com.a.${name}`, samePackage: true }, ...(name === 'String' ? [{ kind: 'symbol', symbolKey: 'java.lang.String' }] : [])];
    expect(r.classifyUse(group('String'), 'src/a/Use.java', 'java')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(r.classifyUse(group('Gone'), 'src/a/Use.java', 'java')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    st.declare('java', 'java.lang.String', 'jdk/lang/String.java');
    expect(r.classifyUse(group('String'), 'src/a/Use.java', 'java')).toEqual({ kind: 'resolved', owner: 'lang', resolvedFile: 'jdk/lang/String.java' });
  });
});

describe('a use written in a stylesheet', () => {
  const files = listedFileView(['a.css', 'b.css'], () => '');
  const resolver = makeResolver({ ownerIndex: { ownerOf: () => 'o' }, symbolTable: new SymbolTable(), resolvePathToFile: makeResolvePathToFile('/nowhere', undefined, undefined, { files }) });
  const use = (callForm, language) => resolver.classifyUse([{ kind: 'path', specifier: 'b.css', callForm }], `a.${language}`, language);

  it('that is computed is not followed', () => {
    for (const language of ['css', 'scss']) expect(use('computed', language)).toEqual({ kind: 'absent', reason: 'unfollowed' });
  });
  it('of a stylesheet names the file beside the sheet', () => {
    for (const language of ['css', 'scss']) {
      for (const form of ['style-import', 'style-from']) expect(use(form, language)).toEqual({ kind: 'resolved', owner: 'o', resolvedFile: 'b.css' });
    }
  });
  it('of an asset names the file beside the sheet', () => {
    for (const language of ['css', 'scss']) {
      for (const form of ['url', 'url-string']) expect(use(form, language)).toEqual({ kind: 'resolved', owner: 'o', resolvedFile: 'b.css' });
    }
  });
  it('that names a script by a bare name leaves the repository', () => {
    for (const language of ['css', 'scss']) expect(use('style-tool', language)).toEqual({ kind: 'absent', reason: 'outside' });
  });
  it('that Sass loads is answered with the file', () => {
    for (const form of ['sass-use', 'sass-import']) expect(use(form, 'scss')).toEqual({ kind: 'resolved', owner: 'o', resolvedFile: 'b.css' });
  });
  // The target is not among the files, so these hold whatever the orders of lookup find.
  it('of a Less file, in the forms Less opens itself, is asked of the resolvers of Less', () => {
    for (const form of ['less-import', 'less-inline', 'less-plugin', 'less-data-uri', 'less-image']) {
      expect(resolver.classifyUse([{ kind: 'path', specifier: 'gone', callForm: form }], 'a.less', 'less')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    }
  });
  it('of a Less file, in a form it shares with CSS, is read as that of CSS', () => {
    for (const form of ['style-import', 'style-from', 'url', 'url-string']) expect(use(form, 'less')).toEqual({ kind: 'resolved', owner: 'o', resolvedFile: 'b.css' });
    expect(use('style-tool', 'less')).toEqual({ kind: 'absent', reason: 'outside' });
    expect(use('computed', 'less')).toEqual({ kind: 'absent', reason: 'unfollowed' });
  });
});

describe('a use written in a page', () => {
  const files = listedFileView(['a.html', 'b.js'], () => '');
  const resolver = makeResolver({ ownerIndex: { ownerOf: () => 'o' }, symbolTable: new SymbolTable(), resolvePathToFile: makeResolvePathToFile('/nowhere', undefined, undefined, { files }) });
  const use = (callForm) => resolver.classifyUse([{ kind: 'path', specifier: 'b.js', callForm }], 'a.html', 'html');

  it('that is computed is not followed', () => {
    expect(use('computed')).toEqual({ kind: 'absent', reason: 'unfollowed' });
  });
  it('names its file, and after a base it is not followed', () => {
    for (const form of ['page', 'page-module']) expect(use(form)).toEqual({ kind: 'resolved', owner: 'o', resolvedFile: 'b.js' });
    expect(use('page-base')).toEqual({ kind: 'absent', reason: 'unfollowed' });
  });
});

describe('a use written in a shell script', () => {
  const files = ['app/b.sh', 'app/x.install', 'lib/x.bash', 'lib/x', 'lib/y.sh', 'one/z.sh', 'two/z.sh', 'one/l/two.bash', 'two/l/two.bash', 'other/l/two', 'bin/tool'];
  /** Each row: the file, the script and what `classifyUse` answers for its one use, with the edge walk's owner. */
  const rows = [
    ['app/a.sh', '. "$(dirname "$0")/b.sh"', 'app/b.sh'],
    ['app/a.sh', '. "$(git rev-parse --show-toplevel)/lib/y.sh"', 'lib/y.sh'],
    ['app/a.sh', '. ./b.sh', 'app/b.sh'],
    ['app/a.zsh', 'source "${0:h}/b.sh"', 'app/b.sh'],
    ['app/a.sh', '"$ROOT/bin/tool" -v', 'bin/tool'],
    ['app/a.sh', 'bash "$ROOT/lib/y.sh"', 'lib/y.sh'],
    ['app/a.sh', '. "$ROOT/l/two.bash"', { ambiguous: ['one/l/two.bash', 'two/l/two.bash'] }],
    ['app/a.sh', '. z.sh', { ambiguous: ['one/z.sh', 'two/z.sh'] }],
    ['app/a.zsh', 'source "$ROOT/l/two.bash"', { ambiguous: ['one/l/two.bash', 'two/l/two.bash'] }],
    ['app/a.zsh', 'source /etc/x.zsh', { reason: 'outside' }],
    ['app/a.sh', '. "$f"', { reason: 'unfollowed' }],
    ['app/a.sh', '. /etc/x.sh', { reason: 'outside' }],
    ['app/a.sh', '# shellcheck source=lib/y.sh\n. "$X"', 'lib/y.sh'],
    ['app/a.sh', '# shellcheck source=nowhere/y.sh\n. ./b.sh', 'app/b.sh'],
    // The command names the file exactly, and several others fit the author's line.
    ['app/a.sh', '# shellcheck source=l/two.bash\n. "$(dirname "$0")/../one/l/two.bash"', 'one/l/two.bash'],
    ['app/a.sh', '# shellcheck source=lib/y.sh\n. "$(dirname "$0")/made.sh"', 'lib/y.sh'],
    ['app/a.bats', 'load ../lib/x', 'lib/x.bash'],
    // The first reading that several files fit ends the use: the plain name is not asked.
    ['app/helper.bash', 'load ../l/two', { ambiguous: ['one/l/two.bash', 'two/l/two.bash'] }],
    ['app/PKGBUILD', 'install=x.install', 'app/x.install'],
  ];
  const onDisk = () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'runes-shell-'));
    for (const file of files) {
      mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
      writeFileSync(path.join(root, file), '');
    }
    return root;
  };
  for (const through of ['disk', 'view']) {
    it(`gets its answer on ${through === 'disk' ? 'a disk' : 'a view'}`, async () => {
      const root = through === 'disk' ? onDisk() : path.join(os.tmpdir(), 'runes-shell-absent');
      try {
        const options = through === 'view' ? { files: listedFileView(files, () => '') } : undefined;
        const resolver = makeResolver({ ownerIndex: { ownerOf: (f) => f }, symbolTable: new SymbolTable(), resolvePathToFile: makeResolvePathToFile(root, undefined, undefined, options) });
        for (const [file, code, want] of rows) {
          const language = file.endsWith('.zsh') ? 'zsh' : 'bash';
          const [use] = await shellUses(code, file, language);
          const candidates = use.slice(use.indexOf(' ') + 1).split(' | ').map((c) => ({ kind: 'path', callForm: c.slice(0, c.indexOf(' ')), specifier: c.slice(c.indexOf(' ') + 1) }));
          const answer = resolver.classifyUse(candidates, file, language);
          const walk = candidates.map((c) => resolver.classify(c, file, language)).find((o) => o.kind !== 'absent');
          if (typeof want === 'string') {
            expect(answer).toEqual({ kind: 'resolved', owner: want, resolvedFile: want });
            expect(walk.resolvedFile).toBe(want);
          } else if (want.ambiguous) {
            expect(answer).toEqual({ kind: 'ambiguous', candidates: want.ambiguous });
            expect(walk).toEqual({ kind: 'ambiguous' });
          } else expect(answer).toEqual({ kind: 'absent', reason: want.reason });
        }
      } finally {
        if (through === 'disk') rmSync(root, { recursive: true, force: true });
      }
    });
  }
  it('passes over the files the consumer excludes', () => {
    const files = listedFileView(['app/b.sh', 'one/l/x.sh', 'out/l/x.sh'], () => '');
    const resolve = makeResolvePathToFile('/nowhere', undefined, (file) => file.startsWith('out/') || file === 'app/b.sh', { files });
    expect(resolve('b.sh', 'app/a.sh', 'bash', false, undefined, 'script-file')).toBe(undefined);
    expect(resolve('l/x.sh', 'app/a.sh', 'bash', false, undefined, 'script-part')).toBe('one/l/x.sh');
  });
  it('asks no other language about several files in the edge walk', () => {
    const asked = [];
    const resolvePathToFile = Object.assign(() => undefined, { explainMiss: (specifier, from, language) => { asked.push(language); return { split: ['a', 'b'] }; } });
    const resolver = makeResolver({ ownerIndex: { ownerOf: (f) => f }, symbolTable: new SymbolTable(), resolvePathToFile });
    for (const language of ['go', 'php', 'python', 'typescript', 'css', 'scss', 'html', 'c', 'cpp', 'rust', 'java', 'kotlin', 'ruby', 'csharp']) expect(resolver.classify({ kind: 'path', specifier: 'x' }, 'app/a', language).kind).toBe('absent');
    expect(asked).toEqual([]);
    expect(resolver.classify({ kind: 'path', specifier: 'x', callForm: 'script-part' }, 'app/a', 'bash')).toEqual({ kind: 'ambiguous' });
  });
  it('is found only under the exact case of its name', () => {
    const resolve = makeResolvePathToFile('/nowhere', undefined, undefined, { files: listedFileView(['app/B.sh'], () => '') });
    expect(resolve('b.sh', 'app/a.sh', 'bash', false, undefined, 'script-file')).toBe(undefined);
    expect(resolve('B.sh', 'app/a.sh', 'bash', false, undefined, 'script-file')).toBe('app/B.sh');
  });
});

describe('the types around a use', () => {
  const hint = { kind: 'path', specifier: 'Order', callForm: 'swift-type', within: 'Card+Found' };
  const make = (resolvePathToFile) => makeResolver({ ownerIndex: { ownerOf: () => 'o' }, symbolTable: new SymbolTable(), resolvePathToFile });

  it('reach the path function and explainMiss as the seventh argument', () => {
    const seen = [];
    const resolve = (...args) => { seen.push(['resolve', args.length, args[6]]); return undefined; };
    resolve.explainMiss = (...args) => { seen.push(['miss', args.length, args[6]]); return 'unfollowed'; };
    const r = make(resolve);
    r.resolve(hint, 'a.swift', 'swift');
    r.classify(hint, 'a.swift', 'swift');
    r.resolveFile(hint, 'a.swift', 'swift');
    expect(r.classifyUse([hint], 'a.swift', 'swift')).toEqual({ kind: 'absent', reason: 'unfollowed' });
    expect(seen.map(([which]) => which).filter((which, i, all) => all.indexOf(which) === i).sort()).toEqual(['miss', 'resolve']);
    expect(seen.every(([, length, within]) => length === 7 && within === 'Card+Found')).toBe(true);
  });
  it('are not needed by a function that takes six arguments', () => {
    const r = make((specifier, fromFile, language, isPackage, symbolTable, callForm) => (callForm === 'swift-type' ? 'b.swift' : undefined));
    expect(r.resolve(hint, 'a.swift', 'swift')).toEqual({ owner: 'o', resolvedFile: 'b.swift' });
    expect(r.classifyUse([hint], 'a.swift', 'swift')).toEqual({ kind: 'resolved', owner: 'o', resolvedFile: 'b.swift' });
  });
});

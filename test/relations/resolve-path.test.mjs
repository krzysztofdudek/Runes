// Moved from Yggdrasil source/cli/tests/unit/relations/resolve-path.test.ts (vitest) to node:test; the assertions are unchanged.
import { describe, it, expect, beforeEach, afterEach } from '../helpers/expect.mjs';
import path from 'node:path';
import fs, { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { tmpdir } from 'node:os';

import { makeResolvePathToFile, makeResolver, listedFileView, SymbolTable } from '@chrisdudek/runes/relations';
import { encodeSwiftFacts } from '../../dist/relations/extractors/swift-facts.mjs';
import { decl, record } from '../helpers/swift-records.mjs';
import { pythonManifestRoots, parseGoModReplaces, parseGoModRequires } from '../helpers/internal/relations.mjs';

// Unit coverage for the production resolvePathToFile dispatcher: it must route
// TS-family languages through resolveTsPath against on-disk files, and return
// undefined for every other (symbol-resolved or not-yet-implemented) language.

describe('makeResolvePathToFile', () => {
  let root;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'resolve-path-'));
    mkdirSync(path.join(root, 'src', 'b'), { recursive: true });
    writeFileSync(path.join(root, 'src', 'b', 'bar.ts'), 'export const bar = 1;\n', 'utf-8');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('resolves a relative TypeScript import against a file on disk', () => {
    const resolve = makeResolvePathToFile(root);
    // NodeNext '.js' specifier rewrites to the '.ts' source that exists on disk.
    expect(resolve('../b/bar.js', 'src/a/foo.ts', 'typescript')).toBe('src/b/bar.ts');
  });

  it('dispatches tsx and javascript through the same TS resolver', () => {
    const resolve = makeResolvePathToFile(root);
    expect(resolve('../b/bar.js', 'src/a/foo.tsx', 'tsx')).toBe('src/b/bar.ts');
    expect(resolve('../b/bar.js', 'src/a/foo.js', 'javascript')).toBe('src/b/bar.ts');
  });

  it('returns undefined when the resolved file does not exist on disk', () => {
    const resolve = makeResolvePathToFile(root);
    expect(resolve('../b/missing.js', 'src/a/foo.ts', 'typescript')).toBeUndefined();
  });

  it('returns undefined for a bare/external specifier', () => {
    const resolve = makeResolvePathToFile(root);
    expect(resolve('zod', 'src/a/foo.ts', 'typescript')).toBeUndefined();
  });

  it('returns undefined for a non-TS language (symbol-resolved or not yet implemented)', () => {
    const resolve = makeResolvePathToFile(root);
    // Even a specifier that would resolve under TS is ignored for other languages.
    expect(resolve('../b/bar.js', 'src/a/foo.py', 'python')).toBeUndefined();
    expect(resolve('../b/bar.js', 'src/a/foo.go', 'go')).toBeUndefined();
    expect(resolve('../b/bar.js', 'src/a/foo.x', '')).toBeUndefined();
  });
});

// The dispatcher routes the non-TS, path-precise languages through their per-language
// disk-backed dep factories (go.mod / Cargo.toml / composer.json discovery, package=dir
// for Java, quoted includes for C/C++, require_relative for Ruby). These build a real
// temp project on disk with each language's manifest and source files and drive the
// production makeResolvePathToFile through every language dispatch arm — including the
// manifest cache-hit (resolve two files under the same manifest dir) and the
// absent-manifest walk-up-to-root → undefined fail-to-silence.
describe('makeResolvePathToFile — per-language dispatch (disk-backed)', () => {
  let root;

  function w(rel, content = '// x\n') {
    const abs = path.join(root, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, content, 'utf-8');
  }

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'resolve-path-langs-'));

    // GO: a module rooted at example.com/app. The go.mod leads with a comment and a
    // blank line before the `module` directive so the comment/blank skip is exercised.
    w('go.mod', '// module manifest\n\nmodule example.com/app\n\ngo 1.21\n');
    w('svc/handler.go', 'package svc\n');
    w('svc/util.go', 'package svc\n');
    w('cmd/main.go', 'package main\n');
    w('cmd/extra.go', 'package main\n');

    // PHP: composer PSR-4 mapping App\ → src/.
    w('composer.json', JSON.stringify({ autoload: { 'psr-4': { 'App\\': 'src/' } } }) + '\n');
    w('src/Payment/Gateway.php', '<?php\n');
    w('app/start.php', '<?php\n');
    w('app/run.php', '<?php\n');

    // JAVA: package = directory; a wildcard import lists the package dir's .java files.
    // A non-.java sibling (package-info-less README) exercises the .java-only filter in
    // javaFilesIn (the directory entry that is skipped).
    w('com/foo/Bar.java', 'package com.foo;\n');
    w('com/foo/App.java', 'package com.foo;\n');
    w('com/foo/Baz.java', 'package com.foo;\n');
    w('com/foo/README.md', '# not java\n');

    // RUST: a crate named "my-crate" (hyphen → underscore identifier rule). A
    // `[workspace]` section with a key precedes `[package]`, so the crate-name scan
    // encounters a non-section line while OUTSIDE the [package] section (the
    // not-in-package skip), then finds the name inside [package].
    w('Cargo.toml', '[workspace]\nresolver = "2"\n\n[package]\nname = "my-crate"\nversion = "0.1.0"\n');
    w('src/lib.rs', '// lib\n');
    w('src/orders/mod.rs', '// orders\n');
    w('src/a.rs', '// a\n');
    w('src/b.rs', '// b\n');
    // A NESTED crate under crates/core (its Cargo.toml is not at the repo root), so
    // crate-root discovery returns a non-empty src dir; two files under its src/ make
    // the second resolution serve the crate root from the crateRootFor cache.
    w('crates/core/Cargo.toml', '[package]\nname = "core"\nversion = "0.1.0"\n');
    w('crates/core/src/lib.rs', '// core lib\n');
    w('crates/core/src/x.rs', '// x\n');
    w('crates/core/src/y.rs', '// y\n');

    // C/C++: a quoted include resolving relative to the including file.
    w('inc/foo.h', '/* h */\n');
    w('csrc/main.c', '#include "../inc/foo.h"\n');

    // RUBY: require_relative resolving relative to the requiring file.
    w('lib/order.rb', '# order\n');
    w('lib/app.rb', "require_relative 'order'\n");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('resolves a Go import through the nearest go.mod module path', () => {
    const resolve = makeResolvePathToFile(root);
    // example.com/app + "/svc" → directory svc/ → its lexically-first .go file.
    expect(resolve('example.com/app/svc', 'cmd/main.go', 'go')).toBe('svc/handler.go');
  });

  it('resolves a Go import from a TOP-LEVEL file (no directory component)', () => {
    // 'root.go' (no directory) exercises the dirname-normalization branch in
    // modulePathFor (posix.dirname returns '.' for a bare filename).
    w('root.go', 'package main\n');
    const resolve = makeResolvePathToFile(root);
    expect(resolve('example.com/app/svc', 'root.go', 'go')).toBe('svc/handler.go');
  });

  it('reads the Go module path once and serves a second file from the cache', () => {
    const resolve = makeResolvePathToFile(root);
    // cmd/main.go and cmd/extra.go share the same nearest go.mod (the repo root); the
    // second resolution hits the modulePathFor cache rather than re-reading go.mod.
    expect(resolve('example.com/app/svc', 'cmd/main.go', 'go')).toBe('svc/handler.go');
    expect(resolve('example.com/app/svc', 'cmd/extra.go', 'go')).toBe('svc/handler.go');
  });

  it('resolves a PHP FQN through composer PSR-4, and serves a second file from the cache', () => {
    const resolve = makeResolvePathToFile(root);
    // app/start.php and app/run.php share the same nearest composer.json (the repo
    // root); the second resolution hits the psr4For cache.
    expect(resolve('App\\Payment\\Gateway', 'app/start.php', 'php')).toBe('src/Payment/Gateway.php');
    expect(resolve('App\\Payment\\Gateway', 'app/run.php', 'php')).toBe('src/Payment/Gateway.php');
  });

  it('resolves a PHP FQN from a TOP-LEVEL file (no directory component)', () => {
    // 'root.php' (no directory) exercises the dirname-normalization branch in
    // psr4For (posix.dirname returns '.' for a bare filename).
    w('root.php', '<?php\n');
    const resolve = makeResolvePathToFile(root);
    expect(resolve('App\\Payment\\Gateway', 'root.php', 'php')).toBe('src/Payment/Gateway.php');
  });

  it('resolves a Java type FQN to its package=dir file', () => {
    const resolve = makeResolvePathToFile(root);
    expect(resolve('com.foo.Bar', 'com/foo/App.java', 'java')).toBe('com/foo/Bar.java');
  });

  it('returns undefined for a Java package FQN without isPackage=true (no fall-through)', () => {
    const resolve = makeResolvePathToFile(root);
    // Without the isPackage flag, a package-directory FQN must NOT fall through to
    // package resolution — the type guard returns undefined instead of a phantom edge.
    expect(resolve('com.foo', 'src/Main.java', 'java')).toBeUndefined();
  });

  it('resolves a Java wildcard package import when isPackage=true and all files share one owner', () => {
    // With isPackage=true and an ownerOf that maps both com/foo .java files to 'foo',
    // the owner set has exactly one member → return the lexically-first file.
    const ownerOf = (f) =>
      f.startsWith('com/foo/') && f.endsWith('.java') ? 'foo' : undefined;
    const resolve = makeResolvePathToFile(root, ownerOf);
    // From a root-level file the ancestor walk reaches com/foo/ at the repo root.
    expect(resolve('com.foo', 'src/Main.java', 'java', true)).toBe('com/foo/App.java');
  });

  it('silences a Java wildcard package import when files split across two owners', () => {
    // Two different owners → 2 distinct values in the owner set → silence (undefined).
    const ownerOf = (f) => {
      if (f === 'com/foo/App.java') return 'node-a';
      if (f === 'com/foo/Bar.java') return 'node-b';
      return undefined;
    };
    const resolve = makeResolvePathToFile(root, ownerOf);
    expect(resolve('com.foo', 'src/Main.java', 'java', true)).toBeUndefined();
  });

  it('excluding one file of a split Java wildcard package attributes the import to whichever owner is left', () => {
    // Same split as above (App.java → node-a, Bar.java → node-b), but App.java is
    // now excluded. Dropping it BEFORE deciding ownership means only Bar.java is
    // left — owned solely by node-b — so the import now attributes to node-b: the
    // exclusion removed App.java from consideration and nothing else.
    const ownerOf = (f) => {
      if (f === 'com/foo/App.java') return 'node-a';
      if (f === 'com/foo/Bar.java') return 'node-b';
      return undefined;
    };
    const isExcluded = (f) => f === 'com/foo/App.java';
    const resolve = makeResolvePathToFile(root, ownerOf, isExcluded);
    expect(resolve('com.foo', 'src/Main.java', 'java', true)).toBe('com/foo/Bar.java');
  });

  it('excluding the OTHER file of the same split package attributes it to the other owner', () => {
    // Mirror of the case above: Bar.java (node-b) excluded this time, leaving
    // App.java (node-a) as the sole remaining owner.
    const ownerOf = (f) => {
      if (f === 'com/foo/App.java') return 'node-a';
      if (f === 'com/foo/Bar.java') return 'node-b';
      return undefined;
    };
    const isExcluded = (f) => f === 'com/foo/Bar.java';
    const resolve = makeResolvePathToFile(root, ownerOf, isExcluded);
    expect(resolve('com.foo', 'src/Main.java', 'java', true)).toBe('com/foo/App.java');
  });

  it('a Java wildcard package split across THREE owners still silences the import after excluding one member', () => {
    // com/foo now has three files, each owned by a different node. Excluding one
    // still leaves two distinct owners among what remains — genuinely still
    // split, so the import stays silent rather than collapsing to a survivor.
    const ownerOf = (f) => {
      if (f === 'com/foo/App.java') return 'node-a';
      if (f === 'com/foo/Bar.java') return 'node-b';
      if (f === 'com/foo/Baz.java') return 'node-c';
      return undefined;
    };
    const isExcluded = (f) => f === 'com/foo/App.java';
    const resolve = makeResolvePathToFile(root, ownerOf, isExcluded);
    expect(resolve('com.foo', 'src/Main.java', 'java', true)).toBeUndefined();
  });

  it('a Java wildcard package where EVERY file is excluded resolves to no owner', () => {
    // Both of com/foo's files belong to node 'foo', but both are excluded —
    // nothing remains to decide ownership from, so the import stays silent
    // (the same silence a wholly-unmapped package gets).
    const ownerOf = (f) =>
      f.startsWith('com/foo/') && f.endsWith('.java') ? 'foo' : undefined;
    const isExcluded = (f) => f.startsWith('com/foo/') && f.endsWith('.java');
    const resolve = makeResolvePathToFile(root, ownerOf, isExcluded);
    expect(resolve('com.foo', 'src/Main.java', 'java', true)).toBeUndefined();
  });

  it('picks a NON-EXCLUDED file to represent a single-owner Java package when the lexically-first one is excluded', () => {
    // Both files belong to 'foo' (not split). App.java sorts first and would
    // normally be the representative, but it is excluded — the representative
    // must shift to Bar.java (the SAME owner's other file), never silence.
    const ownerOf = (f) =>
      f.startsWith('com/foo/') && f.endsWith('.java') ? 'foo' : undefined;
    const isExcluded = (f) => f === 'com/foo/App.java';
    const resolve = makeResolvePathToFile(root, ownerOf, isExcluded);
    expect(resolve('com.foo', 'src/Main.java', 'java', true)).toBe('com/foo/Bar.java');
  });

  it('a Java wildcard package with NO node owner among its files still resolves to a representative file, not undefined', () => {
    // No `ownerOf` mapping owns anything here — the shape a type-covered-only
    // (nodeless) package always has under `coverage.type_level`. The caller
    // that asked for this file is not always the node-owner index: it can be
    // the type-coverage lookup, which has no owner to find at all and instead
    // needs a LIVE file to check the package's matched architecture type
    // against. Silencing unconditionally here — as if nothing could ever
    // consume this answer but the owner index — makes every wildcard import
    // into a nodeless package invisible to that lookup, whether anything is
    // excluded or not.
    const ownerOf = () => undefined;
    const resolve = makeResolvePathToFile(root, ownerOf);
    expect(resolve('com.foo', 'src/Main.java', 'java', true)).toBe('com/foo/App.java');
  });

  it('control: a Java wildcard package where EVERY file is excluded still resolves to no owner, even with the no-node-owner fallback', () => {
    // The fallback above must stop at "no candidate remains" — it must never
    // hand back an excluded file merely because no node happens to own
    // anything either.
    const ownerOf = () => undefined;
    const isExcluded = (f) => f.startsWith('com/foo/') && f.endsWith('.java');
    const resolve = makeResolvePathToFile(root, ownerOf, isExcluded);
    expect(resolve('com.foo', 'src/Main.java', 'java', true)).toBeUndefined();
  });

  it('resolves a Rust crate path through the nearest Cargo.toml src dir', () => {
    const resolve = makeResolvePathToFile(root);
    expect(resolve('crate::orders', 'src/lib.rs', 'rust')).toBe('src/orders/mod.rs');
  });

  it('treats the crate package name (hyphen→underscore) like `crate`', () => {
    const resolve = makeResolvePathToFile(root);
    // `my_crate::a` uses the crate's own package name (Cargo.toml `name = "my-crate"`,
    // hyphen normalized) → rooted like crate, resolving under the crate's src dir.
    expect(resolve('my_crate::a', 'src/lib.rs', 'rust')).toBe('src/a.rs');
  });

  it('resolves crate-root-relative files from a TOP-LEVEL file (no directory component)', () => {
    // 'main.rs' (no directory) exercises the dirname-normalization branch
    // (posix.dirname returns '.' for a bare filename, normalized to '').
    w('main.rs', 'fn main() {}\n');
    const resolve = makeResolvePathToFile(root);
    expect(resolve('crate::a', 'main.rs', 'rust')).toBe('src/a.rs');
  });

  it('resolves a nested-crate path and serves the crate root from the cache on a second file', () => {
    const resolve = makeResolvePathToFile(root);
    // crates/core has its OWN Cargo.toml (not at the repo root), so crate-root
    // discovery returns a non-root src dir. Resolving a second file under the same
    // crate dir serves the crate root from the crateRootFor cache rather than
    // re-walking to a fresh Cargo.toml read.
    expect(resolve('crate::x', 'crates/core/src/lib.rs', 'rust')).toBe('crates/core/src/x.rs');
    expect(resolve('crate::y', 'crates/core/src/y.rs', 'rust')).toBe('crates/core/src/y.rs');
  });

  it('resolves a quoted C/C++ include relative to the including file', () => {
    const resolve = makeResolvePathToFile(root);
    expect(resolve('../inc/foo.h', 'csrc/main.c', 'c')).toBe('inc/foo.h');
    expect(resolve('../inc/foo.h', 'csrc/main.cpp', 'cpp')).toBe('inc/foo.h');
  });

  it('resolves a Ruby require_relative relative to the requiring file', () => {
    const resolve = makeResolvePathToFile(root);
    expect(resolve('order', 'lib/app.rb', 'ruby')).toBe('lib/order.rb');
  });

});

describe('makeResolvePathToFile — a Cargo.toml [package] section with no `name` line', () => {
  it('still resolves the plain `crate::` keyword via srcDir (crateName undefined, no crash)', () => {
    // [package] is present (so the section-tracking `inPackage` flips true) but the
    // ONLY line inside it is `version = "..."`, which the name regex attempts and
    // misses — unlike a line outside [package] (skipped before the match is tried).
    const bareRoot = mkdtempSync(path.join(tmpdir(), 'resolve-path-noname-'));
    try {
      mkdirSync(path.join(bareRoot, 'src'), { recursive: true });
      writeFileSync(path.join(bareRoot, 'Cargo.toml'), '[package]\nversion = "0.1.0"\n', 'utf-8');
      writeFileSync(path.join(bareRoot, 'src', 'lib.rs'), '// lib\n', 'utf-8');
      writeFileSync(path.join(bareRoot, 'src', 'a.rs'), '// a\n', 'utf-8');
      const resolve = makeResolvePathToFile(bareRoot);
      expect(resolve('crate::a', 'src/lib.rs', 'rust')).toBe('src/a.rs');
    } finally {
      rmSync(bareRoot, { recursive: true, force: true });
    }
  });
});

describe('makeResolvePathToFile — a go.mod with no `module` directive (malformed manifest)', () => {
  it('resolves to undefined rather than crashing when the nearest go.mod has no module line', () => {
    // A go.mod that exists but carries only a comment — readModulePath's line scan
    // reaches EOF without a `module <path>` match, so resolution falls through to
    // undefined at this dir; with no OTHER go.mod anywhere up to the root, the walk
    // exhausts the tree and resolution is undefined (never a guessed source root).
    const bareRoot = mkdtempSync(path.join(tmpdir(), 'resolve-path-badmod-'));
    try {
      mkdirSync(path.join(bareRoot, 'vendor'), { recursive: true });
      // A non-comment, non-empty line that is NOT a `module <path>` directive —
      // the match attempt runs and misses, unlike a comment/blank line (skipped
      // before the match is even attempted).
      writeFileSync(path.join(bareRoot, 'vendor', 'go.mod'), 'go 1.21\n', 'utf-8');
      writeFileSync(path.join(bareRoot, 'vendor', 'lib.go'), 'package lib\n', 'utf-8');
      const resolve = makeResolvePathToFile(bareRoot);
      expect(resolve('example.com/anything', 'vendor/lib.go', 'go')).toBeUndefined();
    } finally {
      rmSync(bareRoot, { recursive: true, force: true });
    }
  });
});

// Absent-manifest fail-to-silence: with no go.mod / composer.json / Cargo.toml anywhere,
// each per-language resolver walks up to the repo root, finds no manifest, and returns
// undefined rather than guessing a source root.
describe('parseGoModReplaces — the directory replacements of a go.mod', () => {
  it('reads each form of a replace to a relative directory and nothing else', () => {
    const text = [
      'module example.com/ui',
      'replace example.com/a => ../a // a comment',
      'replace example.com/b v1.2.3 => "./vendor/b"',
      'replace (example.com/c => ../c)',
      'replace (',
      '\t`example.com/d` => ../d',
      '\texample.com/e => example.com/e2 v1.0.0',
      '\texample.com/f => /abs/f',
      '\texample.com/g => ../g v1.0.0',
      '\texample.com/h',
      '\t => ../h',
      '\ta b c => ../x',
      '\t"" => ../y',
      '\texample.com/i => ../i => ../j',
      ')',
      'replacement example.com/k => ../k',
      'require example.com/a v0.0.0',
    ].join('\n');
    expect(parseGoModReplaces(text)).toEqual([
      { modulePath: 'example.com/a', dir: '../a' },
      { modulePath: 'example.com/b', dir: './vendor/b', version: 'v1.2.3' },
      { modulePath: 'example.com/c', dir: '../c' },
      { modulePath: 'example.com/d', dir: '../d' },
    ]);
  });
  it('reads the version each module is required at, the first requirement keeping it', () => {
    const text = 'module m\nrequire example.com/a v1.0.0\nrequire (\n\texample.com/b v2.0.0 // indirect\n\t"example.com/c" v3.0.0\n\texample.com/a v9.0.0\n\tbroken\n)\nrequire (example.com/d v4.0.0)\n';
    expect([...parseGoModRequires(text)]).toEqual([['example.com/a', 'v1.0.0'], ['example.com/b', 'v2.0.0'], ['example.com/c', 'v3.0.0'], ['example.com/d', 'v4.0.0']]);
  });
});

describe('makeResolvePathToFile — absent manifests resolve to undefined', () => {
  let root;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'resolve-path-bare-'));
    mkdirSync(path.join(root, 'svc'), { recursive: true });
    mkdirSync(path.join(root, 'app'), { recursive: true });
    mkdirSync(path.join(root, 'src'), { recursive: true });
    writeFileSync(path.join(root, 'svc', 'handler.go'), 'package svc\n', 'utf-8');
    writeFileSync(path.join(root, 'app', 'start.php'), '<?php\n', 'utf-8');
    writeFileSync(path.join(root, 'src', 'lib.rs'), '// lib\n', 'utf-8');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('Go import with no go.mod ancestor → undefined', () => {
    const resolve = makeResolvePathToFile(root);
    expect(resolve('example.com/app/svc', 'svc/handler.go', 'go')).toBeUndefined();
  });

  it('PHP FQN with no composer.json ancestor → undefined', () => {
    const resolve = makeResolvePathToFile(root);
    expect(resolve('App\\Payment\\Gateway', 'app/start.php', 'php')).toBeUndefined();
  });

  it('Rust path with no Cargo.toml ancestor → undefined', () => {
    const resolve = makeResolvePathToFile(root);
    expect(resolve('crate::orders', 'src/lib.rs', 'rust')).toBeUndefined();
  });
});

describe('makeResolvePathToFile — Python project roots discovered from manifests', () => {
  let root;
  const write = (rel, body = '') => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), body, 'utf-8');
  };

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'resolve-path-py-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('a pyproject.toml makes its src/ child a root (src layout, tests outside src)', () => {
    write('pyproject.toml', '[project]\nname = "shop"\n');
    write('src/core/service.py');
    write('tests/test_service.py');
    expect(makeResolvePathToFile(root)('core.service', 'tests/test_service.py', 'python')).toBe('src/core/service.py');
  });

  it('a workspace member without src/ is its own (flat-layout) root', () => {
    write('packages/lib/setup.cfg', '[metadata]\nname = lib\n');
    write('packages/lib/lib/__init__.py');
    write('packages/lib/lib/util.py');
    write('packages/api/pyproject.toml', '[project]\nname = "api"\n');
    write('packages/api/src/api/main.py');
    expect(makeResolvePathToFile(root)('lib.util', 'packages/api/src/api/main.py', 'python')).toBe(
      'packages/lib/lib/util.py',
    );
  });

  it('skips virtual environments, hidden directories and dependency trees', () => {
    write('.venv/pyvenv.cfg', 'home = /usr/bin\n');
    write('.venv/lib/site-packages/vendored/pyproject.toml');
    write('.venv/lib/site-packages/vendored/src/vendored/x.py');
    write('env/pyvenv.cfg', 'home = /usr/bin\n');
    write('env/pkg/pyproject.toml');
    write('env/pkg/src/envpkg/x.py');
    write('node_modules/pyish/pyproject.toml');
    write('node_modules/pyish/src/pyish/x.py');
    write('app/main.py');
    const resolve = makeResolvePathToFile(root);
    expect(resolve('vendored.x', 'app/main.py', 'python')).toBeUndefined();
    expect(resolve('envpkg.x', 'app/main.py', 'python')).toBeUndefined();
    expect(resolve('pyish.x', 'app/main.py', 'python')).toBeUndefined();
  });

  it('an excluded manifest contributes no root', () => {
    write('packages/lib/pyproject.toml');
    write('packages/lib/src/lib/util.py');
    write('packages/api/src/api/main.py');
    const isExcluded = (p) => p.startsWith('packages/lib/');
    expect(makeResolvePathToFile(root, undefined, isExcluded)('lib.util', 'packages/api/src/api/main.py', 'python')).toBeUndefined();
    expect(makeResolvePathToFile(root)('lib.util', 'packages/api/src/api/main.py', 'python')).toBe('packages/lib/src/lib/util.py');
  });

  it('below a flat project root, a manage.py directory and a conftest.py directory still root their imports (issue 009)', () => {
    write('pyproject.toml', '[project]\nname = "site"\n');
    write('backend/manage.py', 'import shop.views\n');
    write('backend/shop/__init__.py');
    write('backend/shop/views.py', 'from orders.models import Order\n');
    write('backend/orders/__init__.py');
    write('backend/orders/models.py', 'class Order: pass\n');
    write('tests/conftest.py');
    write('tests/helpers.py', 'def make(): return 1\n');
    write('tests/unit/test_a.py', 'from helpers import make\n');
    write('acme/core/__init__.py');
    write('acme/core/service.py', 'import logging\nimport yaml\n');
    write('acme/logging/__init__.py');
    write('acme/yaml/__init__.py');
    const resolve = makeResolvePathToFile(root);
    expect(resolve('orders.models', 'backend/shop/views.py', 'python')).toBe('backend/orders/models.py');
    expect(resolve('helpers', 'tests/unit/test_a.py', 'python')).toBe('tests/helpers.py');
    // the namespace package acme/ is neither, so the 009 trap stays closed
    expect(resolve('logging', 'acme/core/service.py', 'python')).toBeUndefined();
    expect(resolve('yaml', 'acme/core/service.py', 'python')).toBeUndefined();
  });

  it('a source root a pyproject.toml or a setup.cfg names replaces the src/ rule, read from the listed keys only', () => {
    const tree = (manifest, body) => {
      rmSync(root, { recursive: true, force: true });
      mkdirSync(root);
      write(manifest, body);
      write('lib/pkg/__init__.py');
      write('lib/pkg/data/__init__.py');
      write('lib/pkg/data/d.py');
      write('lib/pkg/ui/__init__.py');
      write('lib/pkg/ui/a.py');
      write('tests/test_a.py');
      const resolve = makeResolvePathToFile(root);
      return (spec, from = 'lib/pkg/ui/a.py') => resolve(spec, from, 'python');
    };
    const named = [
      ['pyproject.toml', '[project]\nname = "x"\n\n[tool.setuptools.packages.find]\nwhere = ["lib"]  # the packages\n'],
      ['pyproject.toml', '[tool.setuptools.packages.find]\nwhere = [\n  "lib",\n]\n'],
      ['pyproject.toml', '[tool.setuptools]\npackages.find.where = [\'lib/\']\n'],
      ['pyproject.toml', '[tool.setuptools]\npackage-dir = { "" = "lib" }\n'],
      ['pyproject.toml', '[tool.setuptools.package-dir]\n"" = "lib"\n'],
      ['pyproject.toml', '[tool.poetry]\nname = "x"\npackages = [\n  { include = "pkg", from = "lib" },\n]\n'],
      ['pyproject.toml', '[tool.hatch.build.targets.wheel]\npackages = ["lib/pkg"]\n'],
      ['setup.cfg', '[metadata]\nname = x\n\n[options]\npackage_dir =\n    = lib\npackages = find:\n'],
      ['setup.cfg', '[options]\npackage_dir = =lib\n'],
      ['setup.cfg', '[options.packages.find]\nwhere = lib\n'],
      ['setup.cfg', '[options.packages.find]\n# the packages\nwhere =\n    lib\n'],
      ['pyproject.toml', '[tool.setuptools]\npackages = { find = { where = ["lib"] } }\n'],
      ['pyproject.toml', '[tool.setuptools]\npackage-dir = { "pkg" = "lib/pkg" }\n'],
      ['pyproject.toml', '[[tool.poetry.packages]]\ninclude = "pkg"\nfrom = "lib"\n'],
      ['setup.cfg', '[options]\npackage_dir =\n    pkg = lib/pkg\n'],
    ];
    for (const [manifest, body] of named) {
      const resolve = tree(manifest, body);
      expect(resolve('pkg.data.d.x'), `${manifest}: ${body}`).toBe('lib/pkg/data/d.py');
      expect(resolve('pkg.data.d', 'tests/test_a.py'), `${manifest}: ${body}`).toBe('lib/pkg/data/d.py');
    }
    // Forms the reader does not list, a root outside the repository or not a directory of it, and setup.py's code name no root: the import stays unbound, as at 1.1.0.
    const unread = [
      ['pyproject.toml', '[tool.setuptools.packages.find]\nwhere = "lib"\n'],
      ['pyproject.toml', '[tool.setuptools.packages.find]\nwhere = ["lib", 3]\n'],
      ['pyproject.toml', '[tool.poetry]\npackages = [{ include = "pkg", from = 1 }]\n'],
      ['pyproject.toml', '[tool.setuptools.packages.find]\nwhere = ["/lib"]\n'],
      ['pyproject.toml', '[tool.setuptools.packages.find]\nwhere = ["../lib"]\n'],
      ['pyproject.toml', '[tool.setuptools.packages.find]\nwhere = ["gone"]\n'],
      ['pyproject.toml', '[tool.setuptools.packages.find]\nwhere = ["lib\\\\pkg"]\n'],
      ['pyproject.toml', '[tool.other]\nwhere = ["lib"]\n'],
      ['setup.cfg', '[other]\nwhere = lib\n'],
      ['setup.cfg', '[options]\npackage_dir = =lib\npackage_dir = =lib\n'],
      ['setup.cfg', '[options]\npackage_dir =\n    =lib\n    pkg\n'],
      ['setup.cfg', '[options]\nPackage_Dir = =lib\n'],
      ['setup.cfg', '[options.packages.find]\nWHERE = lib\n'],
      ['pyproject.toml', '[tool.poetry]\npackages = [{ include = "pkg", from = "lib", to = "target" }]\n'],
      ['setup.py', 'from setuptools import setup\nsetup(package_dir={"": "lib"})\n'],
    ];
    for (const [manifest, body] of unread) expect(tree(manifest, body)('pkg.data.d.x', 'tests/test_a.py'), `${manifest}: ${body}`).toBeUndefined();
    // A named root that is not a directory leaves the src/ rule in force.
    write('pyproject.toml', '[tool.setuptools.packages.find]\nwhere = ["gone"]\n');
    write('src/other/m.py');
    expect(makeResolvePathToFile(root)('other.m', 'tests/test_a.py', 'python')).toBe('src/other/m.py');
  });

  it('what setuptools is told stands over a guessed src/ only where setuptools reads it', () => {
    const resolved = (files) => {
      const contents = new Map([...Object.entries(files), ['pkg/m.py', ''], ['src/pkg/m.py', ''], ['lib/pkg/m.py', '']].map(([p, body]) => [`svc/${p}`, body]));
      contents.set('app/main.py', '');
      return makeResolvePathToFile('/nonexistent', undefined, undefined, { files: listedFileView(contents.keys(), (p) => contents.get(p)) })('pkg.m', 'app/main.py', 'python');
    };
    const list = '[tool.setuptools]\npackages = ["pkg"]\n';
    // Automatic discovery: src/ is where setuptools looks.
    expect(resolved({ 'pyproject.toml': '[project]\nname = "x"\n' })).toBe('svc/src/pkg/m.py');
    expect(resolved({ 'pyproject.toml': '[build-system]\nbuild-backend = "setuptools.build_meta:__legacy__"\n' + list })).toBe('svc/pkg/m.py');
    // Another backend reads no setting of setuptools.
    expect(resolved({ 'pyproject.toml': '[build-system]\nbuild-backend = "hatchling.build"\n' + list })).toBe('svc/src/pkg/m.py');
    expect(resolved({ 'pyproject.toml': '[build-system]\nbuild-backend = "hatchling.build"\n', 'setup.cfg': '[options]\npackages = find:\n' })).toBe('svc/src/pkg/m.py');
    // The empty key of package-dir names the directory, whatever stands beside it.
    for (const beside of ['packages = ["pkg"]\n', 'packages = []\n', 'py-modules = ["m"]\n', '[tool.setuptools.packages.find]\n', '[tool.setuptools.packages.find]\ninclude = ["pkg"]\n']) {
      expect(resolved({ 'pyproject.toml': `[tool.setuptools]\npackage-dir = { "" = "lib" }\n${beside}` }), beside).toBe('svc/lib/pkg/m.py');
    }
    for (const value of ['pkg', 'find:', 'find_namespace:', '']) {
      expect(resolved({ 'setup.cfg': `[options]\npackages = ${value}\npackage_dir =\n    = lib\n` }), value).toBe('svc/lib/pkg/m.py');
    }
    // A setup.py may map the name into src/: a file of the project's own directory binds neither copy, one inside a copy binds that copy.
    const both = new Map([['pyproject.toml', list], ['setup.py', ''], ['tests/test_a.py', ''], ['run.py', ''], ...['pkg', 'src/pkg'].flatMap((d) => [[`${d}/__init__.py`, ''], [`${d}/m.py`, ''], [`${d}/n.py`, '']])]);
    const within = makeResolvePathToFile('/nonexistent', undefined, undefined, { files: listedFileView(both.keys(), (p) => both.get(p)) });
    expect(['tests/test_a.py', 'run.py', 'pkg/n.py', 'src/pkg/n.py'].map((from) => within('pkg.m', from, 'python'))).toEqual([undefined, undefined, 'pkg/m.py', 'src/pkg/m.py']);
    // What only the directory beside such a setup.py holds is no module of the repository's other projects, and does not compete with their own.
    const cfg = '[options]\npackages = find:\n';
    const services = new Map(['one', 'two'].flatMap((d) => [[`${d}/setup.cfg`, cfg], [`${d}/setup.py`, ''], [`${d}/src/${d}/m.py`, ''], [`${d}/config.py`, ''], [`${d}/tests/__init__.py`, ''], [`${d}/tests/helper.py`, ''], [`${d}/tests/test_a.py`, '']]));
    services.set('jobs/__init__.py', '').set('jobs/run.py', '');
    services.delete('two/config.py');
    const among = makeResolvePathToFile('/nonexistent', undefined, undefined, { files: listedFileView(services.keys(), (p) => services.get(p)) });
    expect(among('tests.helper', 'one/tests/test_a.py', 'python')).toBe('one/tests/helper.py');
    expect(among('config', 'jobs/run.py', 'python')).toBeUndefined();
    expect(among('one.m', 'jobs/run.py', 'python')).toBe('one/src/one/m.py');
    // A setup.py that maps nothing into src/ changes nothing where only one of the two directories holds the name.
    expect(resolved({ 'pyproject.toml': list, 'setup.py': '', 'src/only/x.py': '' })).toBeUndefined();
  });

  it('with or without a src/, another project gets what setuptools installs and what lies under it, and the project itself all of its directory', () => {
    // Each row: the settings, then the modules that are installed from this tree and the ones left out. setuptools 84.2.1 puts each installed one in the wheel, or imports it from an editable install because it lies under a package of the wheel.
    const tree = ['shop/__init__.py', 'shop/m.py', 'shop/sub/__init__.py', 'shop/sub/m.py', 'shop/sub/deep/__init__.py', 'shop/sub/deep/m.py', 'shop/plain/m.py', 'shopp/__init__.py', 'shopp/m.py', 'bare/m.py', 'ez_setup/__init__.py', 'ez_setup/m.py', 'config.py', 'src/shop/__init__.py', 'src/shop/m.py', 'src/shop/sub/__init__.py', 'src/shop/sub/m.py'];
    const list = (text) => ({ 'pyproject.toml': `[tool.setuptools]\n${text}\n` });
    const find = (text) => ({ 'pyproject.toml': `[tool.setuptools.packages.find]\n${text}\n` });
    const cfg = (text) => ({ 'setup.cfg': `[options]\n${text}\n` });
    const rows = [
      [list('packages = ["shop"]'), ['shop.m', 'shop.sub', 'shop.sub.m', 'shop.sub.deep.m', 'shop.plain.m'], ['shopp.m', 'bare.m', 'config', 'src.shop.m']],
      [list('packages = ["shop.sub"]'), ['shop.sub.m', 'shop.sub.deep.m'], ['shop.m', 'shop.plain.m']],
      [list('packages = ["shop"]\npy-modules = ["config"]'), ['shop.m', 'config'], ['shopp.m']],
      [list('packages = ["shop"]\npy-modules = []'), ['shop.m'], ['config']],
      [list('py-modules = ["shop.m"]'), ['shop.m'], ['shop.sub.m', 'config']],
      // A listed module brings its own package's `__init__.py`, and no other; a listed name is a module, never a package of that name.
      [list('py-modules = ["shop.sub.m"]'), ['shop.sub', 'shop.sub.m'], ['shop']],
      [list('py-modules = ["shop.__init__"]'), ['shop'], ['shop.m']],
      [list('py-modules = ["shop", "config"]'), ['config'], ['shop', 'shop.m']],
      [list('py-modules = []'), [], ['shop.m', 'config']],
      [find(''), ['shop.m', 'shop.sub.m', 'bare.m', 'src.shop.m'], ['config', 'ez_setup.m']],
      [find('namespaces = false'), ['shop.m', 'shop.sub.m', 'shop.plain.m'], ['bare.m', 'src.shop.m']],
      [find('include = ["shop"]'), ['shop.m', 'shop.sub.m', 'shop.sub.deep.m', 'shop.plain.m'], ['shopp.m', 'bare.m']],
      [find('include = ["shop*"]'), ['shop.m', 'shop.sub.m', 'shopp.m'], ['bare.m', 'src.shop.m']],
      [find('include = ["sho?"]'), ['shop.m', 'shop.sub.m'], ['shopp.m']],
      [find('include = ["*.sub"]'), ['shop.sub.m'], ['shop.m']],
      [find('include = ["SHOP*"]'), [], ['shop.m']],
      [find('exclude = ["shop"]'), ['shop.sub.m', 'shopp.m'], ['shop.m']],
      [find('exclude = ["shop.*"]'), ['shop.m', 'shopp.m'], ['shop.sub.m', 'shop.plain.m']],
      // An excluded package under an installed one is left out with what lies under it, but for a package `include` names itself.
      [find('include = ["shop"]\nexclude = ["shop.sub"]'), ['shop.m', 'shop.plain.m'], ['shop.sub', 'shop.sub.m', 'shop.sub.deep.m']],
      [find('exclude = ["shop.sub"]'), ['shop.m', 'shop.sub.deep.m'], ['shop.sub.m']],
      // Read in part or not at all: a set in a pattern, an option that is no array of strings.
      [find('include = ["[st]hop", "bare"]'), ['bare.m'], ['shop.m']],
      [find('exclude = ["[ab]are"]'), [], ['shop.m', 'bare.m']],
      [find('exclude = "bare"\ninclude = ["shop"]'), [], ['shop.m', 'bare.m']],
      [cfg('packages = find:'), ['shop.m', 'shop.sub.m'], ['bare.m', 'config', 'src.shop.m']],
      [cfg('packages = find_namespace:'), ['shop.m', 'bare.m', 'src.shop.m'], ['config']],
      [cfg('packages =\n    find:'), ['shop.m', 'shop.sub.m'], ['bare.m', 'config']],
      [cfg('packages =\n    find_namespace:'), ['shop.m', 'bare.m'], ['config']],
      [cfg('packages = find:\n[options.packages.find]\ninclude = shop*, bare\nexclude =\n    shop.s*'), ['shop.m', 'shopp.m'], ['shop.sub.m', 'bare.m']],
      [cfg('packages = shop\n[options.packages.find]\ninclude = shopp'), ['shop.m'], ['shopp.m']],
      [cfg('py_modules ='), [], ['shop.m', 'config']],
      // pyproject.toml replaces the same key of setup.cfg, and only that one.
      [{ ...cfg('packages = shopp'), ...list('packages = ["shop"]') }, ['shop.m'], ['shopp.m']],
      [{ ...cfg('packages = find:'), ...list('py-modules = []') }, ['shop.m'], ['bare.m']],
    ];
    const flat = tree.filter((p) => !p.startsWith('src/'));
    for (const [files, [manifests, installed, leftOut]] of [tree, flat].flatMap((files) => rows.map((row) => [files, row]))) {
      const contents = new Map([...Object.entries(manifests), ...files.map((p) => [p, ''])].map(([p, body]) => [`svc/${p}`, body]));
      contents.set('app/main.py', '').set('svc/run.py', '');
      const resolve = makeResolvePathToFile('/nonexistent', undefined, undefined, { files: listedFileView(contents.keys(), (p) => contents.get(p)) });
      const file = (m) => [`svc/${m.replaceAll('.', '/')}/__init__.py`, `svc/${m.replaceAll('.', '/')}.py`].find((f) => contents.has(f));
      const there = (modules) => modules.filter((m) => files === tree || !m.startsWith('src.'));
      for (const m of there(installed)) expect(resolve(m, 'app/main.py', 'python'), `${JSON.stringify(manifests)} ${m}`).toBe(file(m));
      for (const m of there(leftOut)) {
        expect(resolve(m, 'app/main.py', 'python'), `${JSON.stringify(manifests)} ${m}`).toBeUndefined();
        expect(resolve.explainMiss(m, 'app/main.py', 'python'), `${JSON.stringify(manifests)} ${m}`).toBe('unfollowed');
        expect(resolve(m, 'svc/run.py', 'python'), `${JSON.stringify(manifests)} ${m}`).toBe(file(m));
      }
    }
  });

  it('what setuptools is told gives way to a directory a setting names, and to what nobody can read', () => {
    const resolver = (contents) => makeResolvePathToFile('/nonexistent', undefined, undefined, { files: listedFileView(Object.keys(contents), (p) => contents[p]) });
    const both = { 'app/main.py': '', 'svc/run.py': '', 'svc/pkg/m.py': '', 'svc/src/pkg/m.py': '', 'svc/lib/pkg/m.py': '' };
    const from = (manifests, more = {}) => resolver({ ...both, ...Object.fromEntries(Object.entries(manifests).map(([name, text]) => [`svc/${name}`, text])), ...more });
    const answer = (manifests) => from(manifests)('pkg.m', 'app/main.py', 'python');
    const cfg = (text) => ({ 'setup.cfg': `[options]\n${text}\n` });
    const toml = (text) => ({ 'pyproject.toml': `[tool.setuptools]\n${text}\n` });
    // The other file names a directory, or one that nobody can follow.
    expect(answer({ ...cfg('packages = pkg'), ...toml('packages.find.where = ["lib"]') })).toBe('svc/lib/pkg/m.py');
    expect(answer({ ...cfg('packages = find:\npackage_dir =\n    = lib'), ...toml('packages = ["pkg"]') })).toBe('svc/lib/pkg/m.py');
    expect(answer({ ...cfg('packages = pkg'), ...toml('packages.find.where = "lib"') })).toBeUndefined();
    // A named directory that is not there leaves the guess, and so does a file that says nothing of packages.
    for (const m of [toml('packages = ["pkg"]\npackage-dir = { "" = "gone" }'), toml('packages.find.where = ["gone"]'), cfg('packages = pkg\npackage_dir =\n    = gone'), cfg('packages = find:\n[options.packages.find]\nwhere = gone'), { 'setup.cfg': '[metadata]\nname = x\n' }]) {
      expect(answer(m), JSON.stringify(m)).toBe('svc/src/pkg/m.py');
    }
    // Without a src/, the same list leaves it out. A setup.py or a backend of the project's own may add to the list, and leaves the directory as it is.
    const flat = (more) => resolver({ 'svc/pyproject.toml': '[tool.setuptools]\npackages = ["other"]\n', 'svc/pkg/m.py': '', 'app/main.py': '', ...more })('pkg.m', 'app/main.py', 'python');
    expect(flat({})).toBeUndefined();
    expect(flat({ 'svc/setup.py': '' })).toBe('svc/pkg/m.py');
    expect(flat({ 'svc/pyproject.toml': '[build-system]\nbuild-backend = "b"\nbackend-path = ["."]\n[tool.setuptools]\npackages = ["other"]\n' })).toBe('svc/pkg/m.py');
    // Where the settings say nothing of packages, nothing changes: discovery, a setup.py alone, another backend.
    for (const manifest of ['[project]\nname = "x"\n', '[build-system]\nbuild-backend = "hatchling.build"\n[tool.setuptools]\npackages = ["other"]\n']) {
      expect(flat({ 'svc/pyproject.toml': manifest }), manifest).toBe('svc/pkg/m.py');
    }
    expect(resolver({ 'svc/setup.py': '', 'svc/pkg/m.py': '', 'app/main.py': '' })('pkg.m', 'app/main.py', 'python')).toBe('svc/pkg/m.py');
    // An empty list without a src/ installs nothing, and the project's own files still find everything, from a directory below too.
    const empty = resolver({ 'svc/pyproject.toml': '[tool.setuptools]\npackages = []\n', 'svc/pkg/__init__.py': '', 'svc/pkg/m.py': '', 'svc/tools/run.py': '', 'svc/run.py': '', 'app/main.py': '' });
    expect(['app/main.py', 'svc/run.py', 'svc/tools/run.py'].map((from) => empty('pkg.m', from, 'python'))).toEqual([undefined, 'svc/pkg/m.py', 'svc/pkg/m.py']);
    // A test fixture's module is no module of the repository for the rest of it, whatever the fixture's list says.
    const sample = resolver({ 'tests/one/pyproject.toml': '[tool.setuptools]\npackages = ["kit"]\n', 'tests/one/kit/m.py': '', 'tests/one/run.py': '', 'app/main.py': '' });
    expect([sample('kit.m', 'tests/one/run.py', 'python'), sample('kit.m', 'app/main.py', 'python'), sample.explainMiss('kit.m', 'app/main.py', 'python')]).toEqual(['tests/one/kit/m.py', undefined, 'outside']);
    // With an empty list a package in src/ still finds itself.
    expect(from(toml('packages = []'), { 'svc/src/own/__init__.py': '', 'svc/src/own/a.py': '', 'svc/src/own/b.py': '' })('own.a', 'svc/src/own/b.py', 'python')).toBe('svc/src/own/a.py');
    expect(from(toml('packages = []'), { 'svc/src/own/__init__.py': '', 'svc/src/own/a.py': '', 'svc/src/own/b.py': '', 'svc/own/__init__.py': '', 'svc/own/a.py': '' })('own.a', 'svc/src/own/b.py', 'python')).toBe('svc/src/own/a.py');
    // Behind a backend of the project's own, and in a test fixture, src/ serves the project's own files alone.
    const only = { 'svc/src/only/m.py': '', 'tests/one/src/only2/m.py': '', 'tests/one/setup.py': '', 'tests/one/pyproject.toml': toml('packages = ["x"]')['pyproject.toml'], 'tests/one/run.py': '' };
    const own = from({ 'pyproject.toml': '[build-system]\nbuild-backend = "b"\nbackend-path = ["."]\n[tool.setuptools]\npackages = ["pkg"]\n' }, only);
    expect([own('only.m', 'svc/run.py', 'python'), own('only.m', 'app/main.py', 'python'), own.explainMiss('only.m', 'app/main.py', 'python')]).toEqual(['svc/src/only/m.py', undefined, 'unfollowed']);
    expect([own('only2.m', 'tests/one/run.py', 'python'), own('only2.m', 'app/main.py', 'python')]).toEqual(['tests/one/src/only2/m.py', undefined]);
    // Beside a setup.py, a module both directories hold is followed in neither, as a package is.
    const module = from({ ...toml('packages = ["pkg"]'), 'setup.py': '' }, { 'svc/conf.py': '', 'svc/src/conf.py': '' });
    expect(['app/main.py', 'svc/run.py'].map((file) => module('conf', file, 'python'))).toEqual([undefined, undefined]);
    // A module pytest's pythonpath holds binds no file when setuptools installs another of that name, and does when setuptools leaves that one out.
    const tested = (listed) => from(toml(`packages = ["${listed}"]`), { 'svc/pkg/__init__.py': '', 'app/pytest.ini': '[pytest]\npythonpath = lib\n', 'app/lib/pkg/__init__.py': '', 'app/lib/pkg/m.py': '', 'app/tests/test_a.py': '' })('pkg.m', 'app/tests/test_a.py', 'python');
    expect([tested('pkg'), tested('other')]).toEqual([undefined, 'app/lib/pkg/m.py']);
  });

  it('a file finds its own project and its own package before what setuptools installs from another', () => {
    const told = '[tool.setuptools]\npackages = ["src"]\n';
    const pkg = (dir, files) => Object.fromEntries(['__init__', ...files].map((f) => [`${dir}/${f}.py`, '']));
    const contents = {
      'one/pyproject.toml': told, 'one/run.py': '', ...pkg('one/src', ['config', 'main']), 'two/pyproject.toml': told, 'two/run.py': '', ...pkg('two/src', ['config', 'main', 'extra']),
      // No manifest: a service nobody packages, whose package is called src too.
      ...pkg('jobs/three/src', ['config', 'main']), 'app/main.py': '',
      // Two copies of a package, of which the list names the one beside src/.
      'svc/pyproject.toml': '[tool.setuptools]\npackages = ["shop"]\n', ...pkg('svc/shop', ['m']), ...pkg('svc/src/shop', ['m', 'n']), ...pkg('svc/src/other', ['m', 'n']), ...pkg('svc/tools/kit', ['m', 'n']),
    };
    const resolve = makeResolvePathToFile('/nonexistent', undefined, undefined, { files: listedFileView(Object.keys(contents), (p) => contents[p]) });
    const answer = (specifier, from) => resolve(specifier, from, 'python');
    expect(answer('src.config', 'one/run.py')).toBe('one/src/config.py');
    expect(answer('src.config', 'one/src/main.py')).toBe('one/src/config.py');
    expect(answer('src.config', 'two/src/main.py')).toBe('two/src/config.py');
    // Its own package, which has no such module: the name may be one its `__init__.py` holds.
    expect(answer('src.extra', 'jobs/three/src/main.py')).toBe('jobs/three/src/__init__.py');
    expect(answer('src.config', 'app/main.py')).toBeUndefined();
    expect(answer('src.extra', 'app/main.py')).toBe('two/src/extra.py');
    expect(answer('other.m', 'svc/src/other/n.py')).toBe('svc/src/other/m.py');
    expect(answer('kit.m', 'svc/tools/kit/n.py')).toBe('svc/tools/kit/m.py');
    expect(answer('shop.m', 'svc/src/shop/n.py')).toBe('svc/src/shop/m.py');
    expect(answer('shop.m', 'app/main.py')).toBe('svc/shop/m.py');
  });

  it('a Python import gets the same answer whatever was asked before it', () => {
    const told = '[tool.setuptools]\npackages = ["x.shop"]\n';
    const contents = {
      // The file is installed as x.shop.m from one project, and is shop.m of another that says nothing of what it installs.
      'svc/pyproject.toml': told, 'svc/src/y.py': '', 'svc/x/pyproject.toml': '[project]\nname = "x"\n', 'svc/x/shop/__init__.py': '', 'svc/x/shop/m.py': '',
      'app/pyproject.toml': '[project]\nname = "app"\n', 'app/run.py': '', 'app/shop/__init__.py': '', 'app/shop/m.py': '', 'app/shop/n.py': '',
      'tests/sample/pyproject.toml': told, 'tests/sample/run.py': '', 'tests/sample/src/y.py': '', 'tests/sample/x/shop/m.py': '',
      // Without a src/: two services that each leave out a config.py, one of them listing a module of the same name as a package left out elsewhere.
      'one/pyproject.toml': '[tool.setuptools]\npackages = ["one"]\n', 'one/one/__init__.py': '', 'one/config.py': '', 'one/run.py': '', 'one/kit/__init__.py': '', 'one/kit/m.py': '',
      // A subpackage under a listed package, one that `exclude` names, and one that two projects hold under a listed package.
      'three/pyproject.toml': '[tool.setuptools]\npackages = ["part", "both"]\n', 'three/part/__init__.py': '', 'three/part/sub/m.py': '', 'three/both/sub/m.py': '', 'three/run.py': '',
      'four/pyproject.toml': '[tool.setuptools.packages.find]\ninclude = ["part", "both"]\nexclude = ["part.sub"]\n', 'four/part/__init__.py': '', 'four/part/sub/m.py': '', 'four/both/sub/m.py': '', 'four/run.py': '',
      'two/pyproject.toml': '[tool.setuptools]\npy-modules = ["kit"]\n', 'two/config.py': '', 'two/kit.py': '', 'two/run.py': '',
    };
    const fresh = () => makeResolvePathToFile('/nonexistent', undefined, undefined, { files: listedFileView(Object.keys(contents), (p) => contents[p]) });
    const questions = ['x.shop.m', 'shop.m', 'x.shop', 'shop', 'shop.m.name', 'y', 'config', 'kit', 'kit.m', 'one', 'part', 'part.sub.m', 'both.sub.m'].flatMap((specifier) => ['app/run.py', 'app/shop/n.py', 'svc/x/shop/m.py', 'tests/sample/run.py', 'one/run.py', 'two/run.py', 'three/run.py', 'four/run.py'].map((from) => [specifier, from, 'python']));
    const alone = questions.map((q) => fresh()(...q));
    const inOrder = fresh();
    expect(questions.map((q) => inOrder(...q))).toEqual(alone);
    const reversed = fresh();
    expect([...questions].reverse().map((q) => reversed(...q)).reverse()).toEqual(alone);
    expect(fresh()('shop.m', 'app/run.py', 'python')).toBeUndefined();
    expect(['app/run.py', 'one/run.py', 'two/run.py'].map((from) => fresh()('config', from, 'python'))).toEqual([undefined, 'one/config.py', 'two/config.py']);
    expect(['app/run.py', 'one/run.py'].map((from) => fresh()('kit.m', from, 'python'))).toEqual(['two/kit.py', 'one/kit/m.py']);
    const each = (specifier) => ['app/run.py', 'three/run.py', 'four/run.py'].map((from) => fresh()(specifier, from, 'python'));
    expect(each('part.sub.m')).toEqual(['three/part/sub/m.py', 'three/part/sub/m.py', 'four/part/sub/m.py']);
    expect(each('both.sub.m')).toEqual([undefined, 'three/both/sub/m.py', 'four/both/sub/m.py']);
  });

  it('a test finds its own project before what setuptools installs from another, also through the pythonpath of pytest', () => {
    const service = (dir) => ({ [`${dir}/pyproject.toml`]: '[tool.setuptools]\npackages = ["src"]\n[tool.pytest.ini_options]\npythonpath = ["."]\n', [`${dir}/src/__init__.py`]: '', [`${dir}/src/config.py`]: '', [`${dir}/tests/test_a.py`]: '' });
    const contents = { ...service('one'), ...service('two') };
    const resolve = makeResolvePathToFile('/nonexistent', undefined, undefined, { files: listedFileView(Object.keys(contents), (p) => contents[p]) });
    expect(['one', 'two'].map((dir) => resolve('src.config', `${dir}/tests/test_a.py`, 'python'))).toEqual(['one/src/config.py', 'two/src/config.py']);
  });

  it('the manifest reader gives each named root relative to the manifest, and nothing for setup.py or a file it cannot read', () => {
    expect(pythonManifestRoots('pyproject.toml', '[tool.setuptools.packages.find]\nwhere = ["lib", "./py/", "a/../b", "."]\n[tool.hatch.build.targets.wheel]\npackages = ["pkg", "src/x/"]\n')).toEqual(['lib', 'py', 'b', '.', '.', 'src']);
    expect(pythonManifestRoots('pyproject.toml', '[tool.poetry]\npackages = [{ include = "a" }, { include = "b", from = "lib" }]\n')).toEqual(['.', 'lib']);
    expect(pythonManifestRoots('pyproject.toml', '[tool.poetry]\npackages = [{ include = "a" }, "b"]\n')).toEqual([]);
    expect(pythonManifestRoots('pyproject.toml', '[tool.poetry]\npackages = [{ include = "a", from = "lib" }, { include = "b", from = "lib", to = "c" }]\n')).toEqual([]);
    expect(pythonManifestRoots('setup.cfg', '[options]\nPACKAGE_DIR = =lib\npackage_dir = =src\n')).toEqual(['src']);
    expect(pythonManifestRoots('pyproject.toml', '[tool.setuptools]\npackage-dir = { "" = "lib", "x" = "y" }\n')).toEqual(['lib']);
    expect(pythonManifestRoots('setup.cfg', '[options]\npackage_dir = =lib, x = y\n[options.packages.find]\nwhere = py, other\n')).toEqual(['lib', 'py']);
    expect(pythonManifestRoots('setup.cfg', '[Options]\nPACKAGE_DIR: =lib\n  ; a comment\n\n[options]\npackage_dir = =lib\n')).toEqual(['lib']);
    expect(pythonManifestRoots('setup.py', 'setup(package_dir={"": "lib"})\n')).toEqual([]);
    expect(pythonManifestRoots('setup.cfg', '  where = lib\n[options.packages.find]\nwhere =\n')).toEqual([]);
    const contents = new Map([['pyproject.toml', '[tool.setuptools.packages.find]\nwhere = ["lib"]\n'], ['lib/pkg/m.py', ''], ['src/pkg/m.py', '']]);
    const unreadable = makeResolvePathToFile('/nonexistent', undefined, undefined, { files: listedFileView(contents.keys(), (p) => (p === 'pyproject.toml' ? undefined : contents.get(p))) });
    expect(unreadable('pkg.m', 'tests/t.py', 'python')).toBe('src/pkg/m.py');
  });

  it('maturin python-source, PDM package-dir and Hatch sources name a source root, read by the same refusing reader', () => {
    const tree = (body) => {
      rmSync(root, { recursive: true, force: true });
      mkdirSync(root);
      write('Cargo.toml', '[package]\nname = "mixed"\nversion = "0.1.0"\n');
      write('pyproject.toml', body);
      write('python/pkg/__init__.py');
      write('python/pkg/data/__init__.py');
      write('python/pkg/data/d.py');
      write('python/pkg/ui/__init__.py');
      write('python/pkg/ui/a.py');
      write('tests/test_a.py');
      const resolve = makeResolvePathToFile(root);
      return (spec, from = 'python/pkg/ui/a.py') => resolve(spec, from, 'python');
    };
    const named = [
      '[build-system]\nbuild-backend = "maturin"\n\n[tool.maturin]\npython-source = "python"\nmodule-name = "pkg._native"\n',
      '[tool]\nmaturin.python-source = \'python/\'\n',
      '[tool.pdm.build]\npackage-dir = "python"\n',
      '[tool.hatch.build.targets.wheel]\nsources = ["python"]\n',
      '[tool.hatch.build]\nsources = ["python"]\n',
      '[tool.hatch.build.targets.wheel]\nsources = { "python" = "" }\n',
      '[tool.hatch.build.targets.wheel.sources]\n"python" = ""\n',
      '[tool.hatch.build.sources]\npython = ""\n',
      '[tool.pdm]\nbuild = { package-dir = "python" }\n',
    ];
    for (const body of named) {
      const resolve = tree(body);
      expect(resolve('pkg.data.d.x'), body).toBe('python/pkg/data/d.py');
      expect(resolve('pkg.data.d', 'tests/test_a.py'), body).toBe('python/pkg/data/d.py');
    }
    // Any other form of these keys names no root.
    const unread = [
      '[tool.maturin]\npython-source = ["python"]\n',
      '[tool.maturin]\npython-packages = ["pkg"]\n',
      '[tool.pdm.build]\npackage-dir = 1\n',
      '[tool.pdm]\npackage-dir = "python"\n',
      '[tool.hatch.build.targets.wheel]\nsources = ["python", 1]\n',
      '[tool.hatch.build.targets.wheel]\nsources = { "python" = "target" }\n',
      '[tool.hatch.build.targets.wheel]\nsources = { "python" = "", "other" = "x" }\n',
      '[tool.hatch.build.targets.wheel.sources]\n"python" = ""\n"other" = "x"\n',
      '[tool.hatch.build.targets.wheel.sources]\n"" = "pkg"\n',
      '[tool.hatch.build.targets.sdist]\nsources = ["python"]\n',
      '[tool.maturin]\npython-source = "../python"\n',
      '[tool.hatch.build]\nsources = "python"\n',
      '[tool.hatch.build]\nsources = { python }\n',
      '[tool.hatch.build]\nsources = { a.b = "" }\n',
    ];
    for (const body of unread) expect(tree(body)('pkg.data.d.x', 'tests/test_a.py'), body).toBeUndefined();
    // Where a setting cannot be followed the package's own files still find their own package, which is no guess.
    expect(tree('[tool.maturin]\npython-source = "../python"\n')('pkg.data.d.x')).toBe('python/pkg/data/d.py');
    expect(pythonManifestRoots('pyproject.toml', '[tool.hatch.build]\nsources = ["a", "b/"]\n[tool.maturin]\npython-source = "py"\n[tool.pdm.build]\npackage-dir = "lib"\n')).toEqual(['py', 'lib', 'a', 'b']);
    // Hatch reads the wheel target's sources alone whenever the target sets them, so the build-wide ones then name nothing, also when the wheel's are refused or empty.
    expect(pythonManifestRoots('pyproject.toml', '[tool.hatch.build]\nsources = ["a", "b/"]\n[tool.hatch.build.targets.wheel.sources]\n"c/d" = ""\n')).toEqual(['c/d']);
    expect(pythonManifestRoots('pyproject.toml', '[tool.hatch.build.targets.wheel]\nsources = ["src"]\n[tool.hatch.build]\nsources = ["lib"]\n')).toEqual(['src']);
    expect(pythonManifestRoots('pyproject.toml', '[tool.hatch.build]\nsources = ["a"]\n[tool.hatch.build.targets.wheel]\nsources = { "b" = "", "c" = "x" }\n')).toEqual([]);
    expect(pythonManifestRoots('pyproject.toml', '[tool.hatch.build]\nsources = ["a"]\n[tool.hatch.build.targets.wheel]\nsources = []\n')).toEqual([]);
    expect(pythonManifestRoots('pyproject.toml', '[tool.hatch.build]\nsources = ["a"]\n[tool.hatch.build.targets.wheel]\nsources = {}\n')).toEqual([]);
  });

  it('a root from configuration never shadows the standard library, and the same tree under src/ answers as before', () => {
    write('pyproject.toml', '[tool.setuptools.packages.find]\nwhere = ["lib", "."]\n');
    write('lib/pkg/__init__.py');
    write('lib/pkg/core.py');
    write('lib/logging/__init__.py');
    write('lib/logging/handlers.py');
    write('tools/run.py');
    write('tools/__init__.py');
    const resolve = makeResolvePathToFile(root);
    expect(resolve('pkg.core', 'lib/pkg/__init__.py', 'python')).toBe('lib/pkg/core.py');
    expect(resolve('logging', 'lib/pkg/core.py', 'python')).toBeUndefined();
    expect(resolve('logging.handlers', 'tools/run.py', 'python')).toBeUndefined();
    expect(resolve.explainMiss('logging.handlers', 'tools/run.py', 'python')).toBe('outside');
    // `.` names the project's own directory, a root as it was without configuration.
    expect(resolve('tools.run', 'lib/pkg/core.py', 'python')).toBe('tools/run.py');
  });

  it('a project in or below a directory named tests, test or fixtures is a root only for the files inside it', () => {
    write('pyproject.toml', '[project]\nname = "tool"\n');
    write('src/tool/__init__.py');
    write('src/tool/chef.py', 'import build\n');
    write('src/tool/app/__init__.py');
    write('src/tool/app/view.py');
    write('tests/test_chef.py', 'import build\nfrom tool.app import view\n');
    write('tests/fixtures/sample/pyproject.toml', '[tool.poetry]\nname = "sample"\n');
    write('tests/fixtures/sample/build.py', 'def run(): pass\n');
    write('tests/fixtures/sample/tool/__init__.py');
    write('tests/fixtures/sample/tool/app/__init__.py');
    write('tests/fixtures/sample/tool/app/view.py');
    write('tests/fixtures/sample/main.py', 'import build\n');
    write('tests/fixtures/sample/tool/runner.py', 'import build\n');
    const resolve = makeResolvePathToFile(root);
    // Outside the fixture, the PyPA build package and the project's own package answer as if no fixture were there.
    for (const from of ['src/tool/chef.py', 'tests/test_chef.py']) {
      expect(resolve('build', from, 'python'), from).toBeUndefined();
      expect(resolve.explainMiss('build', from, 'python'), from).toBe('outside');
      expect(resolve('tool.app.view', from, 'python'), from).toBe('src/tool/app/view.py');
    }
    // Inside it, the fixture's own root still binds its modules.
    expect(resolve('build', 'tests/fixtures/sample/main.py', 'python')).toBe('tests/fixtures/sample/build.py');
    expect(resolve('build', 'tests/fixtures/sample/tool/runner.py', 'python')).toBe('tests/fixtures/sample/build.py');
    // A directory named test or fixtures, at any depth, is one too.
    for (const dir of ['test/data/one', 'pkg/fixtures', 'pkg/fixtures/deep/two']) {
      write(`${dir}/setup.cfg`, '[metadata]\nname = x\n');
      write(`${dir}/onlyhere_${dir.replace(/\//g, '_')}.py`);
      expect(resolve(`onlyhere_${dir.replace(/\//g, '_')}`, 'src/tool/chef.py', 'python'), dir).toBeUndefined();
      expect(makeResolvePathToFile(root)(`onlyhere_${dir.replace(/\//g, '_')}`, `${dir}/inner/x.py`, 'python'), dir).toBe(`${dir}/onlyhere_${dir.replace(/\//g, '_')}.py`);
    }
    // A directory whose name only contains one of these words is no fixture directory.
    write('testing/proj/pyproject.toml', '[project]\nname = "proj"\n');
    write('testing/proj/proj_mod.py');
    expect(makeResolvePathToFile(root)('proj_mod', 'src/tool/chef.py', 'python')).toBe('testing/proj/proj_mod.py');
  });

  it('the importing file\'s own directory is no root when it is a package directory under a discovered root', () => {
    write('pyproject.toml', '[tool.poetry]\nname = "poetry"\npackages = [{ include = "poetry", from = "src" }]\n');
    write('src/poetry/__version__.py');
    write('src/poetry/poetry.py', 'from poetry.__version__ import __version__\nfrom poetry.toml import load\n');
    write('src/poetry/factory.py', 'from poetry.__version__ import __version__\nfrom poetry.json import validate\nfrom poetry.poetry import Poetry\n');
    write('src/poetry/json/__init__.py');
    write('src/poetry/toml/__init__.py');
    write('src/main.py', 'import helper\n');
    write('src/helper.py');
    write('scripts/run.py', 'import util\n');
    write('scripts/util.py');
    const resolve = makeResolvePathToFile(root);
    // `from poetry.json import validate` gives the module use poetry.json and the name use poetry.json.validate.
    for (const spec of ['poetry.__version__', 'poetry.__version__.__version__']) expect(resolve(spec, 'src/poetry/factory.py', 'python'), spec).toBe('src/poetry/__version__.py');
    for (const spec of ['poetry.json', 'poetry.json.validate']) expect(resolve(spec, 'src/poetry/factory.py', 'python'), spec).toBe('src/poetry/json/__init__.py');
    for (const spec of ['poetry.poetry', 'poetry.poetry.Poetry']) expect(resolve(spec, 'src/poetry/factory.py', 'python'), spec).toBe('src/poetry/poetry.py');
    // Never the importing file itself.
    expect(resolve('poetry.__version__', 'src/poetry/poetry.py', 'python')).toBe('src/poetry/__version__.py');
    expect(resolve('poetry.toml', 'src/poetry/poetry.py', 'python')).toBe('src/poetry/toml/__init__.py');
    expect(resolve.explainMiss('poetry.missing.x', 'src/poetry/poetry.py', 'python')).toBe('unfollowed');
    // A file directly in a root, and a script directory outside every root, still have their own directory as a root.
    expect(resolve('helper', 'src/main.py', 'python')).toBe('src/helper.py');
    expect(resolve('util', 'scripts/run.py', 'python')).toBe('scripts/util.py');
    // Below a flat project's own directory, where script folders sit beside the packages, the importer's own directory stays a root.
    write('tools/pyproject.toml', '[project]\nname = "tools"\n');
    write('tools/bin/run.py', 'import helper_tool\n');
    write('tools/bin/helper_tool.py');
    expect(makeResolvePathToFile(root)('helper_tool', 'tools/bin/run.py', 'python')).toBe('tools/bin/helper_tool.py');
  });

  it('whether a directory is a root is judged against each project\'s directory as well as its source roots', () => {
    for (const manifest of ['[project]\nname = "app"\n', '[tool.setuptools.packages.find]\nwhere = ["lib"]\n']) {
      rmSync(root, { recursive: true, force: true });
      mkdirSync(root);
      write('pyproject.toml', manifest);
      write('src/app/__init__.py');
      write('lib/app/__init__.py');
      write('scripts/util.py');
      write('scripts/run.py', 'import util\n');
      write('scripts/sub/run.py', 'import util\n');
      const resolve = makeResolvePathToFile(root);
      // python scripts/sub/run.py puts scripts/sub on sys.path, never scripts/.
      expect(resolve('util', 'scripts/sub/run.py', 'python'), manifest).toBeUndefined();
      expect(resolve.explainMiss('util', 'scripts/sub/run.py', 'python'), manifest).toBe('outside');
      expect(resolve('util', 'scripts/run.py', 'python'), manifest).toBe('scripts/util.py');
    }
    // Below a root manifest, a member's tests package beside its src/ or configured root keeps tests.helpers: pytest inserts the member's directory, the first one up without __init__.py.
    for (const [member, layout] of [['[project]\nname = "member"\n', 'src'], ['[tool.setuptools.packages.find]\nwhere = ["lib"]\n', 'lib']]) {
      rmSync(root, { recursive: true, force: true });
      mkdirSync(root);
      write('pyproject.toml', '[tool.uv.workspace]\nmembers = ["member"]\n');
      write('member/pyproject.toml', member);
      write(`member/${layout}/mpkg/__init__.py`);
      write(`member/${layout}/mpkg/core.py`);
      write('member/tests/__init__.py');
      write('member/tests/helpers.py');
      write('member/tests/unit/__init__.py');
      write('member/tests/unit/test_core.py', 'from tests.helpers import make\nfrom mpkg.core import run\n');
      const resolve = makeResolvePathToFile(root);
      expect(resolve('tests.helpers', 'member/tests/unit/test_core.py', 'python'), layout).toBe('member/tests/helpers.py');
      expect(resolve('tests.helpers.make', 'member/tests/unit/test_core.py', 'python'), layout).toBe('member/tests/helpers.py');
      expect(resolve('mpkg.core', 'member/tests/unit/test_core.py', 'python'), layout).toBe(`member/${layout}/mpkg/core.py`);
    }
  });

  it('inside a project, a package importing itself by its own name and a pytest test module keep the roots Python and pytest give them', () => {
    for (const manifest of ['[project]\nname = "app"\n', '[tool.setuptools.packages.find]\nwhere = ["lib"]\n']) {
      rmSync(root, { recursive: true, force: true });
      mkdirSync(root);
      write('pyproject.toml', manifest);
      write('src/app/__init__.py');
      write('lib/app/__init__.py');
      // A package that runs as myext at all has docs/_ext on sys.path.
      write('docs/_ext/myext/__init__.py', 'from myext.util import helper\n');
      write('docs/_ext/myext/util/__init__.py');
      write('docs/_ext/myext/sub/mod.py', 'import myext.util\n');
      write('docs/_ext/myext/sub/__init__.py');
      write('docs/_ext/other.py');
      // pytest inserts the first directory upward without __init__.py for a test module or a conftest.py.
      write('tests/helpers.py');
      write('tests/unit/__init__.py');
      write('tests/unit/common.py');
      write('tests/unit/test_a.py', 'from helpers import make\nfrom unit.common import c\n');
      write('tests/unit/conftest.py', 'from helpers import make\n');
      write('tests/unit/case_test.py', 'from helpers import make\n');
      write('src/app_tests/test_x.py', 'import helpers_x\n');
      write('src/app_tests/helpers_x.py');
      const resolve = makeResolvePathToFile(root);
      const at = (spec, from) => resolve(spec, from, 'python');
      expect(at('myext.util', 'docs/_ext/myext/__init__.py'), manifest).toBe('docs/_ext/myext/util/__init__.py');
      expect(at('myext.util.helper', 'docs/_ext/myext/__init__.py'), manifest).toBe('docs/_ext/myext/util/__init__.py');
      expect(at('myext.util', 'docs/_ext/myext/sub/mod.py'), manifest).toBe('docs/_ext/myext/util/__init__.py');
      // Only the package's own name: another module beside it stays out of reach, as a plain directory inside the project is no root.
      expect(at('other', 'docs/_ext/myext/__init__.py'), manifest).toBeUndefined();
      for (const from of ['tests/unit/test_a.py', 'tests/unit/conftest.py', 'tests/unit/case_test.py']) {
        expect(at('helpers', from), from).toBe('tests/helpers.py');
        expect(at('unit.common', from), from).toBe('tests/unit/common.py');
      }
      expect(at('helpers_x', 'src/app_tests/test_x.py'), manifest).toBe('src/app_tests/helpers_x.py');
    }
  });

  it('a pytest basedir is a root below a flat project too: a member\'s tests/ without __init__.py whose subdirectories are packages', () => {
    write('m/pyproject.toml', '[project]\nname = "m"\n');
    write('m/m/__init__.py');
    write('m/tests/helpers.py');
    write('m/tests/unit/__init__.py');
    write('m/tests/unit/test_a.py', 'from helpers import make\n');
    expect(makeResolvePathToFile(root)('helpers', 'm/tests/unit/test_a.py', 'python')).toBe('m/tests/helpers.py');
  });

  it('a monorepo of many projects costs file probes in proportion to imports plus projects, not their product (issue 013)', () => {
    // 60 src-layout projects; every module imports three external libraries, its own package and the first project's.
    const projects = 60;
    const calls = [];
    for (let i = 1; i <= projects; i++) {
      write(`proj${i}/pyproject.toml`, `[project]\nname = "proj${i}"\n`);
      write(`proj${i}/src/pkg${i}/__init__.py`);
      for (let m = 1; m <= 3; m++) {
        const from = `proj${i}/src/pkg${i}/m${m}.py`;
        write(from);
        for (const spec of ['requests', 'numpy.linalg', 'pydantic.BaseModel', `pkg${i}.m${(m % 3) + 1}`, 'pkg1.m1']) calls.push([spec, from]);
      }
    }
    const resolve = makeResolvePathToFile(root);
    const realExistsSync = fs.existsSync;
    let probes = 0;
    fs.existsSync = (p) => {
      probes++;
      return realExistsSync(p);
    };
    syncBuiltinESMExports();
    let resolved;
    try {
      resolved = calls.map(([spec, from]) => resolve(spec, from, 'python'));
    } finally {
      fs.existsSync = realExistsSync;
      syncBuiltinESMExports();
    }
    expect(resolved.filter((r) => r !== undefined)).toHaveLength(calls.length * 2 / 5);
    expect(resolved[3]).toBe('proj1/src/pkg1/m2.py');
    expect(resolved[4]).toBe('proj1/src/pkg1/m1.py');
    // today's cost was about six probes per discovered root for every import (60 × 900 × 6); bounded here by a constant per import and per project
    expect(probes).toBeLessThan(10 * (calls.length + projects));
  });
});

// Why a path bound no file, which `makeResolver`'s `classifyUse` reads: a path that leaves the repository (`outside`) and one that names a place of it binding nothing (`unfollowed`), per language; undefined where the readers cannot say.
describe('makeResolvePathToFile — explainMiss tells a path that leaves the repository from one that binds nothing in it', () => {
  const resolverOf = (files) => {
    const contents = new Map(Object.entries(files));
    return makeResolvePathToFile('/nonexistent', undefined, undefined, { files: listedFileView(contents.keys(), (p) => contents.get(p)) });
  };
  it('TypeScript and JavaScript: packages and built-ins leave it; paths, aliases, the baseUrl tree, # imports and its own packages are the repository', () => {
    const r = resolverOf({
      'package.json': '{ "name": "root", "workspaces": ["packages/*"], "imports": { "#lodash": "lodash", "#own": "./src/own.ts", "#both": ["lodash", "./src/x.ts"] } }',
      'packages/lib/package.json': '{ "name": "@acme/lib", "main": "./index.ts" }',
      'tsconfig.json': '{ "compilerOptions": { "baseUrl": "./src", "paths": { "@/*": ["./src/*"], "~cfg": ["./cfg.ts"], "*": ["./types/*"] } } }',
      'src/components/button.ts': '',
      'src/util.ts': '',
      'app/tsconfig.json': '{ "extends": "./missing-base.json" }',
    });
    const why = (spec, from = 'src/main.ts') => r.explainMiss(spec, from, 'typescript');
    expect(why('react')).toBe('outside');
    expect(why('@scope/pkg/sub')).toBe('outside');
    expect(why('node:fs')).toBe('outside');
    expect(why('#lodash')).toBe('outside');
    expect(why('./missing')).toBe('unfollowed');
    expect(why('/public/x')).toBe('unfollowed');
    expect(why('#own')).toBe('unfollowed');
    expect(why('#both')).toBe('unfollowed');
    expect(why('#unknown')).toBe('unfollowed');
    expect(why('@/gone')).toBe('unfollowed');
    expect(why('~cfg')).toBe('unfollowed');
    expect(why('components/missing')).toBe('unfollowed');
    expect(why('util/x')).toBe('unfollowed');
    expect(why('@acme/lib/deep')).toBe('unfollowed');
    expect(why('?raw')).toBeUndefined();
    expect(why('react', 'app/main.ts')).toBeUndefined();
    expect(r.explainMiss('react', 'src/main.js', 'javascript')).toBe('outside');
    const noPackage = resolverOf({ 'src/a.ts': '' });
    expect(noPackage.explainMiss('#x', 'src/a.ts', 'typescript')).toBe('unfollowed');
  });
  it('Python: the standard library and installed packages leave it; a relative import and the project packages are the repository', () => {
    const r = resolverOf({
      'mypkg/__init__.py': '',
      'mypkg/core.py': '',
      'single.py': '',
      'nsdir/thing.py': '',
      'lib/pyproject.toml': '',
      'lib/src/libpkg/__init__.py': '',
      'tests/test_x.py': '',
    });
    const why = (spec, from = 'mypkg/core.py') => r.explainMiss(spec, from, 'python');
    expect(why('os')).toBe('outside');
    expect(why('requests.adapters')).toBe('outside');
    expect(why('.missing')).toBe('unfollowed');
    expect(why('mypkg.gone.thing')).toBe('unfollowed');
    expect(why('single.gone')).toBe('unfollowed');
    expect(why('nsdir.gone')).toBe('unfollowed');
    expect(why('libpkg.gone', 'tests/test_x.py')).toBe('unfollowed');
  });
  it('PHP: a name under a prefix of a Composer map is the repository, any other name leaves it, and without a map nothing is told', () => {
    const r = resolverOf({
      'composer.json': '{ "autoload": { "psr-4": { "App\\\\": "src/", "": "fallback/" }, "psr-0": { "Legacy_": "legacy/" } } }',
      'packages/tool/composer.json': '{ "autoload": { "psr-4": { "Tool\\\\": "src/" } } }',
      'src/Service.php': '',
    });
    const why = (spec, from = 'src/Service.php') => r.explainMiss(spec, from, 'php');
    expect(why('Symfony\\Component\\Console\\Command')).toBe('outside');
    expect(why('\\App\\Generated\\Proxy')).toBe('unfollowed');
    expect(why('Legacy_Thing')).toBe('unfollowed');
    expect(why('Tool\\Missing')).toBe('unfollowed');
    expect(why('../lib/helpers.php')).toBe('unfollowed');
    const none = resolverOf({ 'a.php': '' });
    expect(none.explainMiss('App\\X', 'a.php', 'php')).toBeUndefined();
  });
  it('Rust: crates from elsewhere leave it; crate, self, super, the own crate, path dependencies and crate-root items are the repository', () => {
    const r = resolverOf({
      'Cargo.toml': '[package]\nname = "app"\nedition = "2021"\n\n[dependencies]\ncore_lib = { path = "core_lib" }\nserde = "1"\n',
      'src/main.rs': '',
      'src/lib.rs': '',
      'core_lib/Cargo.toml': '[package]\nname = "core_lib"\nedition = "2021"\n',
      'core_lib/src/lib.rs': '',
      'old/Cargo.toml': '[package]\nname = "old"\n',
      'old/src/lib.rs': 'pub mod util;\n',
    });
    const why = (spec, from = 'src/main.rs') => r.explainMiss(spec, from, 'rust');
    expect(why('std::fmt::Display')).toBe('outside');
    expect(why('serde::Serialize')).toBe('outside');
    expect(why('extern::serde')).toBe('outside');
    expect(why('crate::made::Thing')).toBe('unfollowed');
    expect(why('self::x')).toBe('unfollowed');
    expect(why('super::x')).toBe('unfollowed');
    expect(why('app::gone')).toBe('unfollowed');
    expect(why('core_lib::gone')).toBe('unfollowed');
    expect(why('extern::core_lib::gone')).toBe('unfollowed');
    expect(why('use::1::<block>::x::y')).toBe('unfollowed');
    expect(why('use::1::serde::serde::de')).toBe('outside');
    expect(why('use::1::crate::m::m::x')).toBe('unfollowed');
    expect(why('use::x::y')).toBeUndefined();
    expect(why('extern')).toBeUndefined();
    expect(why('')).toBeUndefined();
    expect(resolverOf({ 'loose/plain.rs': '' }).explainMiss('std::fmt', 'loose/plain.rs', 'rust')).toBeUndefined();
    // Edition 2015: a path starts at the crate root, whose top-level items the pass's table names.
    const table = new SymbolTable();
    table.declare('rust', 'item:util', 'old/src/lib.rs');
    const old = (spec) => r.explainMiss(spec, 'old/src/lib.rs', 'rust', false, table);
    expect(old('util::gone')).toBe('unfollowed');
    expect(old('other::gone')).toBe('outside');
    expect(old('std::fmt')).toBe('outside');
    expect(old('extern::x::as::util::gone')).toBe('unfollowed');
    expect(old('use::1::util::util::gone')).toBe('unfollowed');
  });
  it('Go: packages outside the module leave it; a package of the module that binds nothing is the repository; no module tells nothing', () => {
    const r = resolverOf({ 'go.mod': 'module example.com/m\n', 'empty/README.md': '', 'domain/order.go': '', 'loose/x.go': '' });
    const why = (spec, from = 'domain/order.go') => r.explainMiss(spec, from, 'go');
    expect(why('fmt')).toBe('outside');
    expect(why('example.com/other/x')).toBe('outside');
    expect(why('example.com/m/generated')).toBe('unfollowed');
    expect(why('example.com/m/empty')).toBe('unfollowed');
    const none = resolverOf({ 'loose/x.go': '' });
    expect(none.explainMiss('fmt', 'loose/x.go', 'go')).toBeUndefined();
  });
  it('tells nothing for a language whose readers cannot say', () => {
    const r = resolverOf({ 'a.cs': '', 'a.swift': '' });
    expect(r.explainMiss('Missing', 'a.cs', 'csharp')).toBeUndefined();
    expect(r.explainMiss('missing', 'a.swift', 'swift')).toBeUndefined();
  });
  it('C, C++ and Ruby: an angle include no place of the repository holds leaves it; a quoted include or a require_relative with no file does not', () => {
    const r = resolverOf({ 'a.c': '', 'a.cpp': '', 'a.rb': '' });
    expect(r.explainMiss('<stdio.h>', 'a.c', 'c')).toBe('outside');
    expect(r.explainMiss('missing.h', 'a.c', 'c')).toBe('unfollowed');
    expect(r.explainMiss('<vector>', 'a.cpp', 'cpp')).toBe('outside');
    expect(r.explainMiss('missing', 'a.rb', 'ruby')).toBe('unfollowed');
  });
});

describe('a Swift name', () => {
  const manifest = '// swift-tools-version:6.0\nimport PackageDescription\nlet package = Package(name: "p", targets: [.target(name: "App"), .target(name: "Core")])\n';
  const A = 'Sources/Core/A.swift';
  const B = 'Sources/Core/B.swift';
  const USE = 'Sources/App/Use.swift';
  const view = listedFileView(['Package.swift', A, B, USE], (p) => (p === 'Package.swift' ? manifest : ''));
  const declare = (table, file, facts) => table.declare('swift', `file\t${encodeSwiftFacts(facts)}`, file);
  const type = (key) => record([decl(key, 'struct', { access: 'public' })]);
  const using = record([], [], { imports: [{ path: 'Core', attributes: [] }] });
  const tableOf = (entries) => {
    const table = new SymbolTable();
    for (const [file, facts] of entries) declare(table, file, facts);
    return table;
  };
  const make = (ownerOf, isExcluded) => makeResolvePathToFile('/nowhere', ownerOf, isExcluded, { files: view });
  const ask = (resolve, table, specifier, callForm = 'swift-type', from = USE, within = '') => [
    resolve(specifier, from, 'swift', false, table, callForm, within),
    resolve.explainMiss(specifier, from, 'swift', false, table, callForm, within),
  ];
  const both = [[A, type('Order')], [B, type('Refund')], [USE, using]];

  it('that one owner holds names the first of its files', () => {
    const table = tableOf(both);
    expect(ask(make(() => 'core'), table, 'Core', 'swift-module')).toEqual([A, undefined]);
    expect(ask(make(), table, 'Core', 'swift-module')).toEqual([A, undefined]);
    expect(ask(make(() => 'core'), table, 'Order')).toEqual([A, undefined]);
  });
  it('that two owners hold names none and says the files', () => {
    expect(ask(make((file) => file), tableOf(both), 'Core', 'swift-module')).toEqual([undefined, { split: [A, B] }]);
  });
  it('counts a file no owner holds in no split', () => {
    expect(ask(make((file) => (file === B ? 'core' : undefined)), tableOf(both), 'Core', 'swift-module')).toEqual([B, undefined]);
  });
  it('drops an excluded file before the owners are counted', () => {
    const resolve = make((file) => file, (file) => file === A);
    expect(ask(resolve, tableOf(both), 'Core', 'swift-module')).toEqual([B, undefined]);
    expect(ask(resolve, tableOf(both), 'Order')).toEqual([undefined, undefined]);
  });
  it('says why there is no file, and nothing without a table', () => {
    const resolve = make((file) => file);
    expect(ask(resolve, tableOf(both), 'String')).toEqual([undefined, 'outside']);
    expect(ask(resolve, undefined, 'Order')).toEqual([undefined, undefined]);
    expect(ask(resolve, tableOf(both), 'Order', 'swift-unheard-of')).toEqual([undefined, 'unfollowed']);
  });
  it('is answered from the whole table after it has grown', () => {
    const resolve = make((file) => file);
    const table = tableOf([[A, type('Order')], [USE, using]]);
    expect(ask(resolve, table, 'Refund')).toEqual([undefined, 'outside']);
    declare(table, B, type('Refund'));
    expect(ask(resolve, table, 'Refund')).toEqual([B, undefined]);
  });
  it('is answered from the table it is asked with, two tables in turn', () => {
    const resolve = make((file) => file);
    const one = tableOf([[A, type('Order')], [USE, using]]);
    const other = tableOf([[B, type('Order')], [USE, using]]);
    for (let i = 0; i < 2; i++) expect([ask(resolve, one, 'Order'), ask(resolve, other, 'Order')]).toEqual([[A, undefined], [B, undefined]]);
  });
  it('is looked up in the types around it, for the file and for the reason', () => {
    const resolve = make((file) => file);
    const params = tableOf([[A, type('Item')], [USE, record([decl('Box', 'struct', { params: ['Item'] })], [], { imports: using.imports })]]);
    expect(ask(resolve, params, 'Item')).toEqual([A, undefined]);
    expect(ask(resolve, params, 'Item', 'swift-type', USE, 'Box')).toEqual([undefined, 'outside']);
  });
  it('that several declare binds where one owner holds them all', () => {
    const table = tableOf([[A, record([decl('Order', 'struct', { access: 'private' })])], [B, type('Order')], ['Sources/Net/N.swift', type('Order')], [USE, record([], [], { imports: ['Core', 'Net'].map((path) => ({ path, attributes: [] })) })]]);
    const files = listedFileView(['Package.swift', A, B, 'Sources/Net/N.swift', USE], (p) => (p === 'Package.swift' ? manifest.replace('.target(name: "Core")', '.target(name: "Core"), .target(name: "Net")') : ''));
    const of = (ownerOf) => ask(makeResolvePathToFile('/nowhere', ownerOf, undefined, { files }), table, 'Order');
    expect(of((file) => file)).toEqual([undefined, { split: [B, 'Sources/Net/N.swift'] }]);
    expect(of(() => 'one')).toEqual([B, undefined]);
  });
  it('knows both files of one record', () => {
    const table = tableOf([[A, type('Order')], [B, type('Order')], [USE, using]]);
    expect(ask(make((file) => file), table, 'Order')).toEqual([undefined, { split: [A, B] }]);
  });
  it('does not read a record that cannot be read, nor one of two a file has', () => {
    const broken = tableOf([[USE, using]]);
    broken.declare('swift', 'file\tnot a record', A);
    expect(ask(make(), broken, 'Order')).toEqual([undefined, 'unfollowed']);
    const twice = tableOf([[A, type('Order')], [A, type('Refund')], [USE, using]]);
    expect(ask(make(), twice, 'Order')).toEqual([undefined, 'unfollowed']);
  });
  it('is found without keeping the text of the asking file in memory', () => {
    setFlagsFromString('--expose_gc');
    const collect = runInNewContext('gc');
    const resolve = make();
    const table = tableOf(both);
    ask(resolve, table, 'Order');
    collect();
    const before = process.memoryUsage().heapUsed;
    for (let i = 0; i < 100; i++) {
      // Each name is cut from a text of 200 KB of its own, as an extractor cuts it.
      const text = Array.from(`ALongEnoughName${i}.Inner ${'x '.repeat(100_000)}`).join('');
      expect(ask(resolve, table, /^\S+/.exec(text)[0])).toEqual([undefined, 'outside']);
    }
    collect();
    const grown = process.memoryUsage().heapUsed - before;
    expect(grown < 10_000_000).toBe(true);
    expect(ask(resolve, table, 'Order')).toEqual([A, undefined]);
  });
  it('is the same whatever order the files came in and whatever was asked before', () => {
    const names = ['Core', 'Order', 'Refund', 'String'];
    const forward = tableOf(both);
    const back = tableOf([...both].reverse());
    const one = make((file) => file);
    const other = make((file) => file);
    const answers = names.map((name) => ask(one, forward, name, name === 'Core' ? 'swift-module' : 'swift-type'));
    const reversed = [...names].reverse().map((name) => ask(other, back, name, name === 'Core' ? 'swift-module' : 'swift-type'));
    expect(reversed.reverse()).toEqual(answers);
  });
  it('reaches classifyUse, from the asking file too', () => {
    const table = tableOf([[A, type('Order')], [USE, record([decl('Mine')])]]);
    const resolver = makeResolver({ ownerIndex: { ownerOf: (file) => file }, symbolTable: table, resolvePathToFile: make((file) => file) });
    const use = (specifier) => resolver.classifyUse([{ kind: 'path', specifier, callForm: 'swift-type', within: '' }], USE, 'swift');
    expect(use('Mine')).toEqual({ kind: 'resolved', owner: USE, resolvedFile: USE });
    expect(use('Order')).toEqual({ kind: 'absent', reason: 'outside' });
  });
});

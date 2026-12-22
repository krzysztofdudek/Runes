// Which module a file is in and which module an import names, as docs/languages/swift.md says under "Modules", over a view of listed files.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { listedFileView } from '@chrisdudek/runes/relations';
import { makeSwiftModules } from '../../../dist/relations/extractors/swift-modules-resolve.mjs';
import { makeDiagnosticSink } from '../../../dist/relations/diagnostics.mjs';

const manifest = (targets, deps = '') => `// swift-tools-version:6.0\nimport PackageDescription\nlet package = Package(name: "p", dependencies: [${deps}], targets: [\n${targets}\n])\n`;
const local = (...paths) => paths.map((p) => `.package(path: "${p}")`).join(', ');

/** The modules of a repository with these files and, by the folder of their package, these manifests. */
function repo(files, manifests, report) {
  const texts = new Map(Object.entries(manifests).map(([dir, text]) => [dir === '' ? 'Package.swift' : `${dir}/Package.swift`, text]));
  return makeSwiftModules(listedFileView([...files, ...texts.keys()], (p) => texts.get(p)), report);
}
const label = (m) => (m === undefined ? undefined : `${m.name}@${m.folder}`);
const of = (modules, file) => label(modules.moduleOf(file));
const files = (modules, file) => modules.filesOf(modules.moduleOf(file));
const named = (modules, name, file) => {
  const a = modules.moduleNamed(name, file);
  if (typeof a === 'string') return a;
  return 'ambiguous' in a ? { ambiguous: a.ambiguous.map(label) } : label(a);
};
const each = (modules, table) => {
  for (const [file, answer] of table) expect([file, of(modules, file)]).toEqual([file, answer]);
};

describe('the folder of a target', () => {
  it('is the one named like it in the first of Sources, Source, src and srcs; of a test in Tests first; of a plugin in Plugins', () => {
    const r = repo(['Source/A/a.swift', 'Source/B/b.swift', 'src/A/no.swift', 'Tests/ATests/t.swift', 'Source/BTests/u.swift', 'Plugins/Gen/g.swift', 'Plugins/Other/o.swift', 'Source/Gen/no.swift'],
      { '': manifest('.target(name: "A"), .target(name: "B"), .testTarget(name: "ATests"), .testTarget(name: "BTests"), .plugin(name: "Gen")') });
    each(r, [['Source/A/a.swift', 'A@Source/A'], ['Source/B/b.swift', 'B@Source/B'], ['src/A/no.swift', undefined], ['Tests/ATests/t.swift', 'ATests@Tests/ATests'], ['Source/BTests/u.swift', undefined], ['Plugins/Gen/g.swift', 'Gen@Plugins/Gen'], ['Plugins/Other/o.swift', undefined], ['Source/Gen/no.swift', undefined]]);
  });

  it('looks for a test in Sources when there is no Tests', () => {
    const r = repo(['Sources/A/a.swift', 'Sources/ATests/t.swift'], { '': manifest('.target(name: "A"), .testTarget(name: "ATests")') });
    each(r, [['Sources/ATests/t.swift', 'ATests@Sources/ATests']]);
  });

  it('is the whole of that folder for one target alone, and not for one of two', () => {
    const alone = repo(['Sources/a.swift', 'Sources/deep/b.swift', 'Tests/t.swift', 'Plugins/p.swift'], { '': manifest('.executableTarget(name: "A"), .testTarget(name: "T"), .plugin(name: "P")') });
    each(alone, [['Sources/a.swift', 'A@Sources'], ['Sources/deep/b.swift', 'A@Sources'], ['Tests/t.swift', 'T@Tests'], ['Plugins/p.swift', 'P@Plugins']]);
    for (const other of ['.target(name: "B", path: "x")', '.macro(name: "B")', '.systemLibrary(name: "B")', '.target(name: nameOf(2))']) {
      const r = repo(['Sources/a.swift', 'x/x.swift'], { '': manifest(`.target(name: "A"), ${other}`) });
      each(r, [['Sources/a.swift', undefined]]);
      expect([other, named(r, 'A', 'x/x.swift')]).toEqual([other, 'unfollowed']);
    }
  });

  it('is the written path, from the folder of the manifest, the root of the package for "" and "."', () => {
    const r = repo(['a.swift', 'x/b.swift', 'p/q/c.swift', 'p/d.swift'], { '': manifest('.target(name: "A", path: "."), .target(name: "B", path: "./x/")'), p: manifest('.target(name: "C", path: ""), .target(name: "D", path: "q/../q")') });
    each(r, [['a.swift', 'A@'], ['x/b.swift', 'B@x'], ['p/d.swift', 'C@p'], ['p/q/c.swift', 'D@p/q']]);
  });

  it('is unknown when the path leaves the package or starts at the root of the disk', () => {
    const r = repo(['p/Sources/A/a.swift', 'x/x.swift'], { p: manifest('.target(name: "A", path: "../x"), .target(name: "B", path: "/x")') });
    each(r, [['x/x.swift', undefined], ['p/Sources/A/a.swift', undefined]]);
    expect(named(r, 'A', 'p/Sources/A/a.swift')).toBe('unfollowed');
  });
});

describe('the files of a module', () => {
  it('are every .swift file of its folder, but what exclude: takes out and, with sources:, only what that names', () => {
    const r = repo(['Sources/A/a.swift', 'Sources/A/no.swift', 'Sources/A/no/b.swift', 'Sources/A/nothing.swift', 'Sources/A/r.json', 'Sources/B/in/c.swift', 'Sources/B/one.swift', 'Sources/B/out.swift', 'Sources/B/in/x.swift'],
      { '': manifest('.target(name: "A", exclude: ["no.swift", "no/"]), .target(name: "B", sources: ["in", "./one.swift"], exclude: ["in/x.swift"])') });
    expect(files(r, 'Sources/A/a.swift')).toEqual(['Sources/A/a.swift', 'Sources/A/nothing.swift']);
    expect(files(r, 'Sources/B/one.swift')).toEqual(['Sources/B/in/c.swift', 'Sources/B/one.swift']);
    each(r, [['Sources/A/no.swift', undefined], ['Sources/A/no/b.swift', undefined], ['Sources/A/r.json', undefined], ['Sources/B/out.swift', undefined], ['Sources/A/gone.swift', undefined]]);
  });

  it('are not under a name that starts with a dot, in a bundle folder, or the manifests', () => {
    const skipped = ['.hidden.swift', '.d/a.swift', 'A.docc/a.swift', 'x/B.xcassets/a.swift', 'C.xcodeproj/a.swift', 'D.xcworkspace/a.swift', 'E.playground/a.swift', 'Package.swift', 'Package@swift-6.2.swift'];
    const r = repo(['a.swift', 'x/Package@swift-6.swift', ...skipped], { '': manifest('.target(name: "A", path: ".")') });
    expect(files(r, 'a.swift')).toEqual(['a.swift', 'x/Package@swift-6.swift']);
    for (const f of skipped) expect([f, of(r, f)]).toEqual([f, undefined]);
  });

  it('are not under the folder of another target, a target in a target', () => {
    const r = repo(['Sources/A/a.swift', 'Sources/A/In/b.swift', 'Sources/A/Kit/c.swift', 'Sources/A/Kit/d/e.swift'],
      { '': manifest('.target(name: "A"), .target(name: "Inner", path: "Sources/A/In"), .target(kind: .x, name: "Helper", path: "Sources/A/Kit")') });
    expect(files(r, 'Sources/A/a.swift')).toEqual(['Sources/A/a.swift']);
    each(r, [['Sources/A/In/b.swift', 'Inner@Sources/A/In'], ['Sources/A/Kit/c.swift', undefined], ['Sources/A/Kit/d/e.swift', undefined]]);
  });

  it('are not under the folder of another package, a package in a package', () => {
    const r = repo(['a.swift', 'Tools/b.swift', 'Tools/Sources/T/t.swift'], { '': manifest('.target(name: "A", path: ".")'), Tools: manifest('.target(name: "T")') });
    expect(files(r, 'a.swift')).toEqual(['a.swift']);
    each(r, [['Tools/b.swift', undefined], ['Tools/Sources/T/t.swift', 'T@Tools/Sources/T']]);
  });

  it('are one set for the two branches of an #if, and two modules of one folder stay two', () => {
    const r = repo(['Sources/A/a.swift', 'Sources/A/l.swift', 'Sources/A/w.swift', 'both/x.swift', 'both/y.swift', 'both/z.swift'], {
      '': manifest('#if os(Linux)\n.target(name: "A", exclude: ["w.swift"]),\n#else\n.target(name: "A", exclude: ["l.swift"]),\n#endif\n.target(name: "X", path: "both", sources: ["x.swift", "z.swift"]), .target(name: "Y", path: "both", sources: ["y.swift", "z.swift"])'),
    });
    expect(files(r, 'Sources/A/a.swift')).toEqual(['Sources/A/a.swift', 'Sources/A/l.swift', 'Sources/A/w.swift']);
    each(r, [['both/x.swift', 'X@both'], ['both/y.swift', 'Y@both'], ['both/z.swift', undefined]]);
    expect(r.filesOf(r.moduleOf('both/x.swift'))).toEqual(['both/x.swift', 'both/z.swift']);
  });

  it('of a C target are the headers under include or publicHeadersPath:', () => {
    const r = repo(['Sources/C/c.c', 'Sources/C/include/c.h', 'Sources/C/include/deep/d.h', 'Sources/C/include/module.modulemap', 'Sources/C/private.h', 'Sources/D/api/d.h', 'Sources/D/include/no.h', 'Sources/S/include/s.h', 'Sources/S/s.swift', 'x/x.swift'],
      { '': manifest('.target(name: "C"), .target(name: "D", publicHeadersPath: "api"), .target(name: "S"), .target(name: "X", path: "x")') });
    expect(r.filesOf(r.moduleNamed('C', 'x/x.swift'))).toEqual(['Sources/C/include/c.h', 'Sources/C/include/deep/d.h']);
    expect(r.filesOf(r.moduleNamed('D', 'x/x.swift'))).toEqual(['Sources/D/api/d.h']);
    expect(r.filesOf(r.moduleNamed('S', 'x/x.swift'))).toEqual(['Sources/S/s.swift']);
    each(r, [['Sources/C/include/c.h', 'C@Sources/C'], ['Sources/C/private.h', undefined], ['Sources/S/include/s.h', undefined]]);
  });
});

describe('the module an import names', () => {
  const root = manifest('.target(name: "App"), .target(name: "Core")', local('Kit', './Far/../Kit', 'Missing', '..', '/abs'));
  const layout = ['Sources/App/a.swift', 'Sources/Core/c.swift', 'Kit/Sources/Kit/k.swift', 'Kit/Sources/Core/kc.swift', 'Base/Sources/Base/b.swift', 'Base/Sources/Twin/t.swift', 'Kit/Sources/Twin/t.swift', 'Apart/Sources/Apart/x.swift', 'Apart/Sources/Core/c.swift', 'Scripts/s.swift'];
  const r = repo(layout, {
    '': root,
    Kit: manifest('.target(name: "Kit"), .target(name: "Core"), .target(name: "Twin")', local('../Base', '..')),
    Base: manifest('.target(name: "Base"), .target(name: "Twin")'),
    Apart: manifest('.target(name: "Apart"), .target(name: "Core")'),
  });

  it('is the target of that name in its own package first', () => {
    expect(named(r, 'Core', 'Sources/App/a.swift')).toBe('Core@Sources/Core');
    expect(named(r, 'Core', 'Kit/Sources/Kit/k.swift')).toBe('Core@Kit/Sources/Core');
    expect(named(r, 'App', 'Sources/App/a.swift')).toBe('App@Sources/App');
  });

  it('is then one of a package reached through .package(path:), to any depth', () => {
    expect(named(r, 'Kit', 'Sources/App/a.swift')).toBe('Kit@Kit/Sources/Kit');
    expect(named(r, 'Base', 'Sources/App/a.swift')).toBe('Base@Base/Sources/Base');
    expect(named(r, 'App', 'Kit/Sources/Kit/k.swift')).toBe('App@Sources/App');
  });

  it('is ambiguous for one name in two reached packages, and outside for anything else', () => {
    expect(named(r, 'Twin', 'Sources/App/a.swift')).toEqual({ ambiguous: ['Twin@Base/Sources/Twin', 'Twin@Kit/Sources/Twin'] });
    expect(named(r, 'Apart', 'Sources/App/a.swift')).toBe('outside');
    expect(named(r, 'Foundation', 'Sources/App/a.swift')).toBe('outside');
  });

  it('for a file in no target is the one module of that name in the repository, and two are ambiguous', () => {
    for (const file of ['Scripts/s.swift', 'Package.swift']) {
      expect(of(r, file)).toBe(undefined);
      expect(named(r, 'Apart', file)).toBe('Apart@Apart/Sources/Apart');
      expect(named(r, 'Core', file)).toEqual({ ambiguous: ['Core@Apart/Sources/Core', 'Core@Kit/Sources/Core', 'Core@Sources/Core'] });
      expect(named(r, 'SwiftUI', file)).toBe('outside');
    }
  });

  it('is unfollowed for the name of an unknown target', () => {
    const u = repo(['Sources/A/a.swift', 'lib/Sources/U/u.swift', 'other/Sources/V/v.swift', 'x.swift'], {
      '': manifest('.target(name: "A"), .target(name: "U", path: base)', local('lib')),
      lib: manifest('.target(name: "U"), .target(kind: .x, name: "V")'),
      other: manifest('.target(name: "V")'),
    });
    expect(named(u, 'U', 'Sources/A/a.swift')).toBe('unfollowed');
    expect(named(u, 'V', 'Sources/A/a.swift')).toBe('unfollowed');
    expect(named(u, 'V', 'x.swift')).toBe('unfollowed');
  });

  it('never is a plugin', () => {
    const p = repo(['Sources/A/a.swift', 'Plugins/Gen/g.swift'], { '': manifest('.target(name: "A"), .plugin(name: "Gen")') });
    expect(named(p, 'Gen', 'Sources/A/a.swift')).toBe('outside');
  });

  it('is found through a manifest under no dot folder, and in a repository without one nothing is', () => {
    const d = repo(['.build/checkouts/x/Sources/X/x.swift', 'a.swift'], { '.build/checkouts/x': manifest('.target(name: "X")') });
    expect(named(d, 'X', 'a.swift')).toBe('outside');
    const none = repo(['a.swift'], {});
    expect(of(none, 'a.swift')).toBe(undefined);
    expect(named(none, 'X', 'a.swift')).toBe('outside');
  });
});

describe('what the reader of modules tells and keeps', () => {
  it('tells an unknown place of a manifest as config-unreadable, with its line', () => {
    const told = [];
    const r = repo(['Sources/A/a.swift'], { '': manifest('.target(name: "A"),\n.target(name: computed)') }, makeDiagnosticSink((d) => told.push(d)));
    of(r, 'Sources/A/a.swift');
    named(r, 'A', 'b.swift');
    expect(told.map((d) => [d.code, d.file, d.line, d.column])).toEqual([['config-unreadable', 'Package.swift', 5, 1]]);
    expect(told[0].message.includes('line 5')).toBe(true);
  });

  it('reads each manifest once and lists each folder once however often it is asked', () => {
    const counted = { read: 0, list: 0 };
    const text = manifest('.target(name: "A")');
    const view = listedFileView(['Package.swift', 'Sources/A/a.swift', 'Sources/A/d/b.swift', 'x.swift'], () => text);
    const r = makeSwiftModules({ ...view, read: (p) => (counted.read++, view.read(p)), list: (d) => (counted.list++, view.list(d)) });
    const ask = () => {
      r.filesOf(r.moduleOf('Sources/A/a.swift'));
      r.moduleNamed('A', 'x.swift');
      r.moduleNamed('B', 'Sources/A/d/b.swift');
    };
    ask();
    const once = { ...counted };
    for (let i = 0; i < 100; i++) ask();
    expect(counted).toEqual(once);
    expect(once.read).toBe(1);
  });
});

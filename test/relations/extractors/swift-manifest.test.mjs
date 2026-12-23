// What Runes reads in a `Package.swift`, row by row of the table "What is read in a manifest" of docs/languages/swift.md, and the targets of the manifests under test/fixtures/swift-manifests.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parseSwiftManifest } from '../../../dist/relations/extractors/swift-manifest.mjs';
import { assertLinear, counted, SMALL } from '../../helpers/work.mjs';

const pkg = (targets, extra = '') => `// swift-tools-version:6.0\nimport PackageDescription\n${extra}let package = Package(\n  name: "p",\n  targets: [\n${targets}\n  ]\n)\n`;
const read = (targets, extra) => parseSwiftManifest(pkg(targets, extra));
/** `kind module path [-excluded] [+sources] [headers=] [?]` */
const line = (t) => [
  t.kind, t.module ?? '?', t.path === undefined ? '-' : t.path === null ? '?' : `"${t.path}"`,
  ...t.exclude.map((e) => `-${e}`), ...(t.sources ?? []).map((s) => `+${s}`),
  ...(t.publicHeadersPath === undefined ? [] : [`headers=${t.publicHeadersPath}`]), ...(t.known ? [] : ['unknown']),
].join(' ');
const lines = (m) => m.targets.map(line);
const where = (m) => m.unreadable.map((u) => u.line);

describe('a Swift manifest, row by row', () => {
  it('reads every kind of target', () => {
    const m = read(`.target(name: "A"), .executableTarget(name: "B"), .testTarget(name: "C"),\n .macro(name: "D"), .plugin(name: "E", capability: .buildTool()), .systemLibrary(name: "F", pkgConfig: "f")`);
    expect(lines(m)).toEqual(['target A -', 'executableTarget B -', 'testTarget C -', 'macro D -', 'plugin E -', 'systemLibrary F -']);
    expect(where(m)).toEqual([]);
  });

  it('gives a module the name an import writes', () => {
    const m = read(`.target(name: "App-Core"), .target(name: "3D.Kit"), .target(name: "Zażółć")`);
    expect(m.targets.map((t) => [t.name, t.module])).toEqual([['App-Core', 'App_Core'], ['3D.Kit', '_D_Kit'], ['Zażółć', 'Zażółć']]);
  });

  it('reads path, exclude, sources and publicHeadersPath', () => {
    const m = read(`.target(name: "A", path: "x/y", exclude: ["one", "two/three"], sources: ["s"], publicHeadersPath: "inc"), .target(name: "B", path: ""), .target(name: "C", path: ".", exclude: [],)`);
    expect(lines(m)).toEqual(['target A "x/y" -one -two/three +s headers=inc', 'target B ""', 'target C "."']);
    expect(m.targets[2].sources).toBe(undefined);
  });

  it('takes no call that stands in dependencies: or plugins:', () => {
    const m = read(`.target(name: "A", dependencies: [.target(name: "B"), "C"] + [.target(name: "D")], plugins: [.plugin(name: "P")]),\n .testTarget(name: "T", dependencies: flag ? [.target(name: "E")] : []),\n helper(name: "H", dependencies: [.target(name: "F")])`);
    expect(lines(m)).toEqual(['target A -', 'testTarget T -']);
  });

  it('takes no product and no call that only a dependency has, wherever it is written', () => {
    const m = read(`.target(name: "A")`, `let deps: [Target.Dependency] = [.target(name: "B", condition: .when(platforms: [.linux])), .plugin(name: "P", package: "q"), .product(name: "C", package: "c")]\nlet products: [Product] = [.plugin(name: "A", targets: ["A"])]\n`);
    expect(lines(m)).toEqual(['target A -']);
    expect(where(m)).toEqual([]);
  });

  it('reads a target wherever else it is: added later, in a variable, in each branch of #if', () => {
    const m = read(`.target(name: "A")`, `var more: [Target] = [\n#if os(Linux)\n  .target(name: "L", exclude: ["a"]),\n#elseif os(Windows)\n  .target(name: "W"),\n#else\n  .target(name: "O")\n#endif\n]\nif true { package.targets += [.testTarget(name: "T")] }\npackage.targets.append(Target.executableTarget(name: "E"))\n`);
    expect(lines(m)).toEqual(['target L - -a', 'target W -', 'target O -', 'testTarget T -', 'executableTarget E -', 'target A -']);
  });

  it('reads the local packages and no other', () => {
    const m = read('', `let d = [.package(path: "../A"), .package(name: "B", path: "B"), .package(url: "https://example.com/c", from: "1.0.0"), .package(id: "x.y", exact: "1.0.0")]\n`);
    expect(m.packages).toEqual([{ path: '../A', line: 3 }, { path: 'B', line: 3 }]);
  });

  it('says where a name, a path and a local package are computed', () => {
    const m = read(`.target(name: prefix + "A"),\n .target(name: "B\\(n)"),\n .target(name: "C", path: "\\(root)/C"),\n .target(name: "D", path: base),\n .target(),\n .target(name: "E")`, `let p = .package(path: env)\n`);
    expect(lines(m)).toEqual(['target ? - unknown', 'target ? - unknown', 'target C ? unknown', 'target D ? unknown', 'target ? - unknown', 'target E -']);
    expect(where(m)).toEqual([3, 7, 8, 9, 10, 11]);
    expect(m.packages).toEqual([{ path: null, line: 3 }]);
  });

  it('calls a target unknown when a label is not the Package Manager\'s: a helper of the manifest', () => {
    const m = read(`.target(kind: .exported, name: "DequeModule", dependencies: ["x"]),\n .target(name: "A", directory: "d"),\n .testTarget("T")`);
    expect(lines(m)).toEqual(['target DequeModule - unknown', 'target A - unknown', 'testTarget ? - unknown']);
    expect(where(m)).toEqual([6, 7, 8]);
    expect(m.unreadable[0].column).toBe(1);
  });

  it('counts the plain strings of an exclude: and a sources: that hold anything else', () => {
    const m = read(`.target(name: "A", exclude: ["a", dir + "/b", "\\(c)", "d",]),\n .target(name: "B", exclude: ["e"] + more),\n .target(name: "C", sources: list),\n .target(name: "D", exclude: flag ? ["f"] : ["g", "h"]),\n .target(name: "E", sources: [\n#if os(Linux)\n "l"\n#else\n "m"\n#endif\n ])`);
    expect(lines(m)).toEqual(['target A - -a -d', 'target B - -e', 'target C -', 'target D - -f -g -h', 'target E - +l +m']);
    expect(m.targets[2].sources).toEqual([]);
    expect(where(m)).toEqual([6, 7, 8, 9]);
  });

  it('reads strings in all four forms, with their escapes', () => {
    const m = read(`.target(name: "a\\"b", path: #"c\\d"e"#),\n .target(name: """\n    Multi\n    """, path: #"""\n  x/"""y\n  """#, exclude: ["\\u{41}\\t", ##"q"#r"##])`);
    expect(m.targets.map((t) => [t.name, t.path, t.exclude])).toEqual([['a"b', 'c\\d"e', []], ['Multi', 'x/"""y', ['A\t', 'q"#r']]]);
  });

  it('reads the lines of a multiline string as Swift does: less the indentation, joined by an escape, an escaped end kept', () => {
    const m = read(`.target(name: "A", path: """\n    a/\\\n    b\n    """, exclude: ["""\n    one\\ntwo\n    """, """\n    first\n      second\n\n    third\n    """, """\r\n  crlf\r\n  end\r\n  """])`);
    expect([m.targets[0].path, m.targets[0].exclude]).toEqual(['a/b', ['one\ntwo', 'first\n  second\n\nthird', 'crlf\nend']]);
  });

  it('says which call holds a name alone', () => {
    const m = read(`.target(name: "A"), .target(name: "B", dependencies: []), .target(name: n)`);
    expect(m.targets.map((t) => t.bare)).toEqual([true, false, false]);
  });

  it('reads nothing from a comment or a string', () => {
    const m = read(`// .target(name: "A")\n /* .target(name: "B") /* nested */ .target(name: "C") */\n .target(name: "D", exclude: ["x" /* , "y" */, "z" // ]\n ]),\n .target(name: "E", swiftSettings: [.define("]) .target(name: \\"F\\")"), .define("\\(x + ")" + y)")]),`, `let re = #/ .target(name: "G") "/#\nlet s = """\n .target(name: "H")\n """\nfunc target(name: String) -> Target { .init(name: name) }\n`);
    expect(lines(m)).toEqual(['target D - -x -z', 'target E -']);
  });

  it('reads a manifest with a byte order mark, CRLF or lone CR, backticks and brackets nobody closed', () => {
    for (const eol of ['\r\n', '\r']) {
      const m = parseSwiftManifest(`\uFEFF// a${eol}let t = [.\`target\`(name: "A"),${eol}  .target(name: n)]${eol}`);
      expect(lines(m)).toEqual(['target A -', 'target ? - unknown']);
      expect(where(m)).toEqual([3]);
    }
    expect(lines(parseSwiftManifest('let p = Package(targets: [.target(name: "A", path: "p"'))).toEqual(['target A "p"']);
    expect(lines(parseSwiftManifest(') ] } .target(name: "B") "unclosed\n /* unclosed'))).toEqual(['target B -']);
    expect(parseSwiftManifest('')).toEqual({ targets: [], packages: [], unreadable: [] });
  });
});

describe('a large Swift manifest', () => {
  const measure = (text, targets) => () => {
    const { value, steps } = counted(() => {
      let m;
      for (let i = 0; i < 10; i++) m = parseSwiftManifest(text);
      return m;
    });
    expect(value.targets.length).toBe(targets);
    return { value, steps };
  };
  const flat = (n) => pkg(Array.from({ length: n }, (_, i) => `.target(name: "M${i}", dependencies: ["x"], exclude: ["a", "b"]),`).join('\n'));
  const deep = (n) => pkg(`.target(name: "A", swiftSettings: ${'f(['.repeat(n)}${'])'.repeat(n)})`);
  const open = (n) => pkg(`${'.target(name: x(' .repeat(n)}`);

  it('is read in linear time: 100 KB of targets, deep nesting and calls inside calls', async () => {
    const n = 1600;
    expect(flat(n).length > 100_000).toBe(true);
    await assertLinear(measure(flat(n * SMALL), n * SMALL), measure(flat(n), n));
    await assertLinear(measure(deep(25_000 * SMALL), 1), measure(deep(25_000), 1));
    await assertLinear(measure(open(6000 * SMALL), 6000 * SMALL), measure(open(6000), 6000));
  });
});

const root = fileURLToPath(new URL('../../fixtures/swift-manifests/', import.meta.url));
const manifests = readdirSync(root, { recursive: true }).map((p) => p.replaceAll('\\', '/')).filter((p) => p.endsWith('Package.swift')).sort();
const EXPECTED = {
  'swift-cross-ui/APITool/Package.swift': `
executableTarget APITool -`,
  'swift-cross-ui/Examples/Package.swift': `
executableTarget ControlsExample -
executableTarget CounterExample -
executableTarget RandomNumberGeneratorExample -
executableTarget WindowingExample -
executableTarget GreetingGeneratorExample -
executableTarget NavigationExample -
executableTarget SplitExample -
executableTarget SpreadsheetExample -
executableTarget StressTestExample -
executableTarget NotesExample -
executableTarget PathsExample -
executableTarget WebViewExample -
executableTarget HoverExample -
executableTarget ForEachExample -
executableTarget AdvancedCustomizationExample -
executableTarget ColorsExample -
executableTarget GradientsExample -
executableTarget IconsExample -
executableTarget MusicPlayerExample -
executableTarget FontsExample -
executableTarget TapGesturesExample -
executableTarget ControlFocusabilityTest -
executableTarget ObservableExample -
package ".."`,
  'swift-cross-ui/Package.swift': `
target ? - unknown
target SwiftCrossUI - -Builders/ViewBuilder.swift.gyb -Builders/SceneBuilder.swift.gyb -Builders/TableRowBuilder.swift.gyb -Views/TupleView.swift.gyb -Views/TupleViewChildren.swift.gyb -Views/TableRowContent.swift.gyb -Scenes/TupleScene.swift.gyb
target _SwiftCrossUIPortingKit -
testTarget SwiftCrossUITests -
target SwiftCrossUIMetadataSupport -
target DefaultBackend -
target AppKitBackend -
target GtkBackend -
target Gtk3Backend -
systemLibrary CGtk -
target Gtk - -LICENSE.md
executableTarget GtkExample -
target GtkCHelpers -
executableTarget GtkCodeGen - -GirFiles
systemLibrary CGtk3 -
target Gtk3 - -LICENSE.md
executableTarget Gtk3Example -
target Gtk3CHelpers -
target UIKitBackend -
target WinUIBackend -
target WinUIInterop -
target DummyBackend -
executableTarget LayoutPerformanceBenchmark "Benchmarks/LayoutPerformanceBenchmark"
macro SwiftCrossUIMacrosPlugin -
target AndroidBackend - -Kotlin
target AndroidBackendShim -
testTarget Gtk3BackendTests -
unreadable 50`,
  'swift-nio/Benchmarks/Package.swift': `
executableTarget NIOPosixBenchmarks "Benchmarks/NIOPosixBenchmarks"
executableTarget NIOCoreBenchmarks "Benchmarks/NIOCoreBenchmarks"
package "../"`,
  'swift-nio/IntegrationTests/allocation-counter-tests-framework/template/AtomicCounter/Package.swift': `
target AtomicCounter -`,
  'swift-nio/IntegrationTests/allocation-counter-tests-framework/template/HookedFunctionsDoHook/Package.swift': `
target HookedFunctions -
package "../AtomicCounter"`,
  'swift-nio/IntegrationTests/allocation-counter-tests-framework/template/HookedFunctionsDoNotHook/Package.swift': `
target HookedFunctions -
package "../AtomicCounter"`,
  'swift-nio/Package.swift': `
target NIOCore - -CMakeLists.txt
target _NIODataStructures - -CMakeLists.txt
target _NIOBase64 - -CMakeLists.txt
target NIOEmbedded - -CMakeLists.txt
target NIOPosix - -CMakeLists.txt -CMakeLists.txt -PrivacyInfo.xcprivacy
target NIO - -CMakeLists.txt
target _NIOConcurrency - -CMakeLists.txt
target NIOFoundationEssentialsCompat - -CMakeLists.txt
target NIOFoundationCompat - -CMakeLists.txt
target CNIOAtomics - -CMakeLists.txt
target CNIOPosix - -CMakeLists.txt
target CNIOSHA1 - -CMakeLists.txt
target CNIOOpenBSD - -CMakeLists.txt
target CNIOFreeBSD - -CMakeLists.txt
target CNIOLinux - -CMakeLists.txt
target CNIODarwin - -CMakeLists.txt
target CNIOWindows - -CMakeLists.txt
target CNIOWASI - -CMakeLists.txt
target NIOConcurrencyHelpers - -CMakeLists.txt
target NIOHTTP1 - -CMakeLists.txt
target NIOWebSocket - -CMakeLists.txt
target CNIOLLHTTP - -CMakeLists.txt
target NIOTLS - -CMakeLists.txt
target NIOTestUtils - -CMakeLists.txt
target NIOFS "Sources/NIOFS" -CMakeLists.txt -CMakeLists.txt -PrivacyInfo.xcprivacy
target NIOFSFoundationCompat "Sources/NIOFSFoundationCompat" -CMakeLists.txt
target _NIOFileSystem "Sources/_NIOFileSystem" -CMakeLists.txt -CMakeLists.txt -PrivacyInfo.xcprivacy
target _NIOFileSystemFoundationCompat "Sources/_NIOFileSystemFoundationCompat" -CMakeLists.txt
target NIOFileSystem - -CMakeLists.txt
executableTarget NIOTCPEchoServer - -README.md
executableTarget NIOTCPEchoClient - -README.md
executableTarget NIOEchoServer - -README.md
executableTarget NIOEchoClient - -README.md
executableTarget NIOHTTP1Server - -README.md
executableTarget NIOHTTP1Client - -README.md
executableTarget NIOChatServer - -README.md
executableTarget NIOChatClient - -README.md
executableTarget NIOWebSocketServer - -README.md
executableTarget NIOWebSocketClient - -README.md
executableTarget NIOMulticastChat -
executableTarget NIOUDPEchoServer - -README.md
executableTarget NIOUDPEchoClient - -README.md
executableTarget NIOAsyncAwaitDemo -
executableTarget NIOPerformanceTester -
testTarget NIOCoreTests -
testTarget NIOEmbeddedTests -
testTarget NIOPosixTests -
testTarget NIOConcurrencyHelpersTests -
testTarget NIODataStructuresTests -
testTarget NIOBase64Tests -
testTarget NIOHTTP1Tests -
testTarget NIOTLSTests -
testTarget NIOWebSocketTests -
testTarget NIOTestUtilsTests -
testTarget NIOFoundationCompatTests -
testTarget NIOTests -
testTarget NIOSingletonsTests -
testTarget NIOFSTests -
testTarget NIOFSIntegrationTests - -Test Data
testTarget NIOFSFoundationCompatTests -
package "../swift-atomics"
package "../swift-collections"
package "../swift-system"
unreadable 104
unreadable 276
unreadable 306`,
  'swift-nio/dev/stackdiff/Package.swift': `
executableTarget stackdiff -
target Stacks -
testTarget StacksTests -`,
  'vapor/Benchmarks/Package.swift': `
executableTarget VaporBenchmarks "VaporBenchmarks"
package ".."`,
  'vapor/Package.swift': `
target Vapor -
systemLibrary CVaporZlib -
macro VaporMacrosPlugin -
target VaporMacros -
target VaporOpenAPI -
executableTarget Development -
target VaporTesting -
testTarget VaporTests -
testTarget VaporMacroTests -
testTarget VaporMacroIntegrationTests -
testTarget VaporOpenAPITests -`,
  'vapor/Performance/Package.swift': `
executableTarget PerformanceServer "Sources/PerformanceServer"
package ".."`,
  'written-here/Kettle/Package.swift': `
target Kettle -
testTarget KettleTests -`,
  'written-here/Shelf/Package.swift': `
target Shelf -
package "../Teapot"
package "../Kettle"`,
  'written-here/Teapot/Package.swift': `
target Teapot -
package "../Kettle"`,
  'written-here/Till/Package.swift': `
target Till -
testTarget TillTests -
package "../Shelf"
package "../Teapot"
package "../Kettle"`,
};

describe('the manifests of three public repositories and four written here', () => {
  it('are all here', () => {
    expect(manifests.length).toBe(16);
    expect(Object.keys(EXPECTED).sort()).toEqual(manifests);
  });
  for (const file of manifests) {
    it(file, () => {
      const m = parseSwiftManifest(readFileSync(join(root, file), 'utf8'));
      expect([...lines(m), ...m.packages.map((p) => `package ${JSON.stringify(p.path)}`), ...m.unreadable.map((u) => `unreadable ${u.line}`)]).toEqual(EXPECTED[file].trim().split('\n'));
    });
  }
});

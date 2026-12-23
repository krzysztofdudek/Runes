// The record of one Swift file, row by row of "What declares a name" in docs/languages/swift.md. The access expected here was read off swiftc 6.4.4 (-print-ast, and a second module that uses the name).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { swiftExtractor } from '../../../dist/relations/extractors/swift.mjs';
import { swiftFileFacts } from '../../../dist/relations/extractors/swift-declares.mjs';
import { decodeSwiftFacts } from '../../../dist/relations/extractors/swift-facts.mjs';
import { lineReader } from '../../../dist/relations/extractors/lines.mjs';
import { makeSwiftLookup } from '../../../dist/relations/extractors/swift-resolve.mjs';
import { makeSwiftModules } from '../../../dist/relations/extractors/swift-modules-resolve.mjs';
import { listedFileView } from '@chrisdudek/runes/relations';
import { assertLinear, counted as work } from '../../helpers/work.mjs';

const facts = (code) => withParsedFile('A.swift', code, (tree) => {
  const declared = swiftExtractor.declarations(parsedFile('A.swift', code, tree, 'swift'));
  assert.equal(declared.length, 1, 'one key for a file');
  assert.equal(declared[0].symbolKey.slice(0, 5), 'file\t');
  assert.equal(declared[0].line, 1);
  const read = decodeSwiftFacts(declared[0].symbolKey.slice(5));
  assert.ok(read, 'the record reads back');
  return read;
});

/** `key kind access` of each declaration, and `name:kind:access` of its members. */
const shown = (list) => list.map((d) => [d.key, d.kind, d.access, ...d.members.map((m) => `${m.name}:${m.kind}:${m.access}`)].join(' '));
const members = (list) => list.map((m) => `${m.name}:${m.kind}:${m.access}`);

test('every kind of type declares its name, and nested ones are declared under it', async () => {
  const f = await facts('struct A { struct B { enum C { protocol D {} } } }\nclass E {}\nactor F {}\nprotocol G { associatedtype H; typealias I = Int }\ntypealias J = A\n');
  assert.deepEqual(shown(f.declarations), ['A struct internal', 'A+B struct internal', 'A+B+C enum internal', 'A+B+C+D protocol internal', 'E class internal', 'F actor internal', 'G protocol internal', 'G+H associatedtype internal', 'G+I typealias internal', 'J typealias internal']);
  assert.equal(f.damaged, false);
  assert.deepEqual(f.unseen, []);
});

test('functions and variables of a file are declarations, those of a type are members', async () => {
  const f = await facts('func f() {}\nfunc f(_ x: Int) {}\nlet a = 1, b: Int = 2\nvar (c, (d, _)) = (1, (2, 3))\nlet _ = 4\nlet (l: m, n: o): (l: Int, n: Int) = (l: 1, n: 2)\nstruct S { func g() {}; func g(_ x: Int) {}; static var h = 0, i = 1; let (j, k) = (1, 2); init() {}; deinit {}; subscript(x: Int) -> Int { x } }\n');
  assert.deepEqual(shown(f.declarations), ['f func internal', 'a value internal', 'b value internal', 'c value internal', 'd value internal', 'm value internal', 'o value internal', 'S struct internal g:func:internal h:value:internal i:value:internal j:value:internal k:value:internal']);
});

test('the cases of an enum are members with the access of the enum, its methods are not', async () => {
  const f = await facts('public enum E { case a(Int, b: String), c\n indirect case d(E)\n func f() {}\n struct N {} }\nprivate enum F { case x }\n');
  assert.deepEqual(shown(f.declarations), ['E enum public a:case:public c:case:public d:case:public f:func:internal', 'E+N struct internal', 'F enum private x:case:private']);
});

test('a member of a protocol has the access of the protocol', async () => {
  const f = await facts('public protocol P { associatedtype E; func f(); var v: Int { get }; typealias R = Int }\nprivate protocol Q { func g() }\n');
  assert.deepEqual(shown(f.declarations), ['P protocol public f:func:public v:value:public', 'P+E associatedtype public', 'P+R typealias public', 'Q protocol private g:func:private']);
});

test('what an extension holds has its access where it writes none of its own', async () => {
  const f = await facts(`public extension T {
  func a() {}
  private func b() {}
  internal var c: Int { 0 }
  struct N { func inner() {} }
  typealias A = Int
}
private extension T { func d() {}; public func e() {}; struct M {} }
fileprivate extension T { func f() {} }
package extension T { func g() {} }
internal extension T { public func h() {} }
extension T { func i() {}; open class K {} }
`);
  assert.deepEqual(f.extensions.map((e) => members(e.members)), [
    ['a:func:public', 'b:func:private', 'c:value:internal'], ['d:func:private', 'e:func:public'], ['f:func:private'], ['g:func:package'], ['h:func:public'], ['i:func:internal'],
  ]);
  assert.deepEqual(shown(f.declarations), ['extension T+N struct public inner:func:internal', 'extension T+A typealias public', 'extension T+M struct private', 'extension T+K class public']);
});

test('who writes a property says nothing of who sees it', async () => {
  const f = await facts('public struct T { public private(set) var a = 0; private(set) var b = 0; fileprivate(set) public var c = 0 }\npublic private(set) var glob = 0\nopen class O {}\nfileprivate struct F {}\npackage struct P {}\n');
  assert.deepEqual(shown(f.declarations), ['T struct public a:value:public b:value:internal c:value:public', 'glob value public', 'O class public', 'F struct private', 'P struct package']);
});

test('an extension is written with the name of the extended type', async () => {
  const f = await facts('extension Order {}\nextension API.V2: P, Q {}\nextension [Order] {}\nextension [String: Int] {}\nextension Order? { struct X {} }\nextension Array<Int> {}\nextension M::Box.Inner {}\nextension `Self`.`Type` {}\n');
  assert.deepEqual(f.extensions.map((e) => e.name), ['Order', 'API.V2', 'Swift.Array', 'Swift.Dictionary', 'Swift.Optional', 'Array', 'M::Box.Inner', 'Self.Type']);
  assert.deepEqual(f.extensions[1].supers, ['P', 'Q']);
  assert.deepEqual(shown(f.declarations), ['extension Swift.Optional+X struct internal']);
});

test('an extension declares its members and nested types, for a type of a library too', async () => {
  const f = await facts('extension Color { static let ink = 1; func f() {}; struct Page { struct Row {} } }\n');
  assert.deepEqual(members(f.extensions[0].members), ['ink:value:internal', 'f:func:internal']);
  assert.deepEqual(shown(f.declarations), ['extension Color+Page struct internal', 'extension Color+Page+Row struct internal']);
});

test('supertypes, type parameters and aliases are written names', async () => {
  const f = await facts(`class Base {}
struct S<T: P, each U>: P, M::Q, A.B<Int>, @unchecked Sendable, ~Copyable where T: Equatable {}
protocol R: P where Self: Q, Self.E == Int, E: M {}
typealias Rows = [Order]
typealias Map = [String: Order]
typealias Opt = Order?
typealias G<T> = T
typealias PQ = P & M::Q
typealias An = any P & Sendable
typealias Tu = (Int, String)
typealias Fn = (Int) -> Void
typealias Me = Order.Type
typealias In = [3 of Order]
typealias Deep = Box<Int>.Inner
enum E: String { case a }
`);
  const by = (key) => f.declarations.find((d) => d.key === key);
  assert.deepEqual(by('S').supers, ['P', 'M::Q', 'A.B', 'Sendable']);
  assert.deepEqual(by('S').params, ['T', 'U']);
  assert.deepEqual(by('R').supers, ['P', 'Q']);
  assert.deepEqual(by('E').supers, ['String']);
  assert.deepEqual(f.declarations.filter((d) => d.kind === 'typealias').map((d) => [d.key, ...d.alias]), [
    ['Rows', 'Swift.Array'], ['Map', 'Swift.Dictionary'], ['Opt', 'Swift.Optional'], ['G', 'T'], ['PQ', 'P', 'M::Q'], ['An', 'P', 'Sendable'], ['Tu'], ['Fn'], ['Me'], ['In', 'Swift.InlineArray'], ['Deep', 'Box.Inner'],
  ]);
  assert.deepEqual(by('G').params, ['T']);
});

test('a type in brackets by itself is that type, a tuple is none', async () => {
  const f = await facts('typealias T = (A)\ntypealias U = ((A.B)).C\ntypealias V = (any P & Q)\ntypealias W = (A, B)\ntypealias X = ()\nstruct S: (P), Q {}\nextension (A) { struct Z {} }\n');
  assert.deepEqual(f.declarations.map((d) => [d.key, ...d.alias, ...d.supers]), [['T', 'A'], ['U', 'A.B.C'], ['V', 'P', 'Q'], ['W'], ['X'], ['S', 'P', 'Q'], ['extension A+Z']]);
});

test('what Self must be stands with its extension and in the key of what is in it, and is no supertype of the protocol', async () => {
  const f = await facts(`extension P where Self: Q & M::R, Self: A.B, E: X { typealias Out = Int; func f() { struct L {} } }
extension P { typealias Plain = Int }
extension P: S where Self: (Q) {}
`);
  assert.deepEqual(f.extensions.map((e) => [e.name, e.selfTypes, e.supers]), [['P', ['Q', 'M::R', 'A.B'], []], ['P', [], []], ['P', ['Q'], ['S']]]);
  assert.deepEqual(f.declarations.map((d) => d.key), ['extension P where Q M::R A.B+Out', 'extension P where Q M::R A.B+local 1+L', 'extension P+Plain']);
});

test('no other constraint of an extension says what Self must be', async () => {
  const f = await facts('extension P where Self == S {}\nextension P where E: Q, Self.E: Q, E == Q {}\nextension P { func f() where Self: Q {} }\nextension P where S == Self {}\n');
  assert.deepEqual(f.extensions.map((e) => e.selfTypes), [[], [], [], []]);
});

test('an extension of what no name can say declares nothing, and what it holds is only possible', async () => {
  const f = await facts('extension P & Q { struct In {}; func g() {} }\nstruct A {}\n');
  assert.deepEqual([f.damaged, f.declarations.map((d) => d.key), f.extensions, f.unseen], [false, ['A'], [], ['In', 'g']]);
});

test('a protocol names no type parameters: its angle brackets name associated types', async () => {
  const f = await facts('protocol P<E> { associatedtype E: Sequence = [Int] }\n');
  assert.deepEqual(f.declarations[0].params, []);
  assert.deepEqual([f.declarations[1].supers, f.declarations[1].alias], [['Sequence'], []]);
});

test('backticks are no part of a name, and a macro is declared by its name', async () => {
  const f = await facts('struct `class` { let `let` = 0; func `func`() {}; enum `enum` { case `case` } }\nfunc `repeat`() {}\n@freestanding(expression) public macro stringify<T>(_ v: T) -> (T, String) = #externalMacro(module: "M", type: "T")\ninfix operator +++\nprecedencegroup G { associativity: left }\n');
  assert.deepEqual(shown(f.declarations), ['class struct internal let:value:internal func:func:internal', 'class+enum enum internal case:case:internal', 'repeat func internal', 'stringify macro public']);
});

test('a type declared in a function is recorded under the line it starts on', async () => {
  const f = await facts(`struct Card {
  func f() {
    struct Row { struct Cell {} }
    let c = {
      class K {}
    }
  }
  var v: Int {
    enum G {}
    return 0
  }
  init() { struct I {} }
  subscript(i: Int) -> Int { struct S {}; return i }
}
func top() {
  typealias In = Int
  func inner() {
    struct Deep {}
  }
}
let clo = { struct Cl {} }
if true { struct If {} }
for _ in 0..<1 { struct Loop {} }
extension Int { func f() { struct X {} } }
`);
  assert.deepEqual(f.declarations.map((d) => d.key), [
    'Card', 'Card+local 3+Row', 'Card+local 3+Row+Cell', 'Card+local 5+K', 'Card+local 9+G', 'Card+local 12+I', 'Card+local 13+S', 'top', 'local 16+In', 'local 18+Deep', 'clo', 'local 21+Cl', 'local 22+If', 'local 23+Loop', 'extension Int+local 24+X',
  ]);
  assert.deepEqual(members(f.declarations[0].members), ['f:func:internal', 'v:value:internal']);
});

test('lines are counted as an editor counts them, in a file with a lone CR too', async () => {
  const f = await facts('func f() {\r  struct A {}\r}\r');
  assert.equal(f.declarations[1].key, 'local 2+A');
});

test('nothing is taken from a branch of #if false, both branches of any other count', async () => {
  const f = await facts(`#if os(Linux)
struct A {}
#elseif canImport(Foundation)
struct B {}
#else
struct C {}
#endif
#if false
struct Dead {}
import Dead
#else
struct Live {}
#endif
#if DEBUG
#if false
struct Nested {}
#endif
#endif
struct S {
#if false
  var dead: Int
#elseif DEBUG
  var live: Int
#elseif false
  var gone: Int
#endif
}
enum E {
#if false
  case no
#else
  case yes
#endif
}
`);
  assert.deepEqual(shown(f.declarations), ['A struct internal', 'B struct internal', 'C struct internal', 'Live struct internal', 'S struct internal live:value:internal', 'E enum internal yes:case:internal']);
  assert.deepEqual(f.imports, []);
});

test('imports are written with their kind and attributes', async () => {
  const f = await facts('import Foundation\n@testable @_exported import App\npublic import A.B\n@_spi(X) import struct M.T\nimport func M::g\n#if os(Linux)\nimport Glibc\n#endif\n');
  assert.deepEqual(f.imports, [
    { path: 'Foundation', attributes: [] }, { path: 'App', attributes: ['testable', '_exported'] }, { path: 'A.B', attributes: [] }, { path: 'M.T', attributes: ['_spi'], kind: 'struct' }, { path: 'M::g', attributes: [], kind: 'func' }, { path: 'Glibc', attributes: [] },
  ]);
});

test('an error after a type leaves it standing and makes later names only possible', async () => {
  const f = await facts('struct Before { var x: Int }\n%%% struct Lost\nstruct After { struct In {} }\nfunc g() {}\nvar V = 1\n');
  assert.equal(f.damaged, true);
  assert.deepEqual(shown(f.declarations), ['Before struct internal x:value:internal']);
  for (const name of ['Lost', 'After', 'g', 'V']) assert.ok(f.unseen.includes(name), name);
});

test('an error inside a type: the type stands and the names in its text are possible members', async () => {
  const f = await facts('struct Broken {\n  var ok: Int\n  func f( { let Hidden = 1 }\n}\n');
  assert.equal(f.damaged, true);
  assert.equal(f.declarations[0].key, 'Broken');
  assert.ok(f.declarations[0].unseen.includes('Hidden'));
});

test('a brace nobody opened does not put members at the top of the file', async () => {
  const f = await facts('class A\n  var lost = 0\n  struct Gone {}\n}\n');
  assert.equal(f.damaged, true);
  assert.ok(!f.declarations.some((d) => d.key === 'lost' || d.key === 'Gone'));
  for (const name of ['A', 'Gone']) assert.ok(f.unseen.includes(name), name);
});

test('sound code the grammar cannot read: the members after it are not taken for declarations of the file', async () => {
  const f = await facts(`struct Issue {
  func f(_ x: Int) -> Int {
    let y = if x > 0 {
      #if os(Linux)
      1
      #else
      2
      #endif
    } else { 3 }
    return y
  }
  var later: Int { 0 }
  func after() {}
  struct Nested {}
}
`);
  assert.equal(f.damaged, true);
  for (const key of ['later', 'after', 'Nested']) assert.ok(!f.declarations.some((d) => d.key === key), key);
});

test('a missing closing brace leaves the type with its names possible', async () => {
  const f = await facts('struct Open {\n  var a = 0\n');
  assert.equal(f.damaged, true);
  assert.deepEqual(shown(f.declarations).map((s) => s.split(' ')[0]).filter((k) => k !== 'Open'), []);
});

test('an extension with an error holds the names of its text as possible members', async () => {
  const f = await facts('extension T {\n  func f( { let Hidden = 1 }\n}\n');
  assert.equal(f.damaged, true);
  assert.ok(f.extensions[0].unseen.includes('Hidden'));
});

/** What `name` in `Use.swift` of the module App leads to, where App holds the damaged file too and `Core` a public type of that name. */
const beside = async (damaged, name, { use = '', within = '' } = {}) => {
  const texts = { 'Package.swift': 'let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App")])\n', 'Sources/Core/Core.swift': `public struct ${name} {}\n`, 'Sources/App/Damaged.swift': damaged, 'Sources/App/Use.swift': `import Core\n${use}` };
  const records = new Map();
  for (const [file, text] of Object.entries(texts)) records.set(file, await facts(text));
  assert.equal(records.get('Sources/App/Damaged.swift').damaged, true);
  return makeSwiftLookup(records, makeSwiftModules(listedFileView(Object.keys(texts), (f) => texts[f]))).resolve(name, 'swift-type', 'Sources/App/Use.swift', within);
};

test('a closing brace too few: the types after it may be those of the file', async () => {
  const code = 'struct A {\n  func f() {\n    let x = 1\n}\nstruct B {}\n';
  assert.ok((await facts(code)).unseen.includes('B'));
  assert.equal(await beside(code, 'B'), 'unfollowed');
  assert.equal(await beside('func f() {\n  if x {\n}\nstruct B {}\n', 'B'), 'unfollowed');
});

test('a closing brace too many: what reads as declared by the file may stand in a type', async () => {
  const code = 'let a = 1\nstruct A {\n  func f() { } }\n  struct Style {}\n  var v: Int { 0 }\n}\nstruct Z {}\n';
  const f = await facts(code);
  assert.deepEqual(shown(f.declarations), ['a value internal', 'A struct internal f:func:internal']);
  assert.deepEqual((await facts(`${'\n'.repeat(300)}${code}`)).declarations, f.declarations, 'blank lines before the first word');
  for (const name of ['Style', 'v', 'Z']) assert.ok(f.unseen.includes(name), name);
  assert.equal(await beside(code, 'Style'), 'unfollowed');
  assert.deepEqual(await beside(code, 'A'), { files: ['Sources/App/Damaged.swift'] });
});

test('a closing brace too many is found in an #if, after an error of its own, and past a brace that is opened', async () => {
  const rest = 'struct Style {}\n';
  for (const code of [
    `#if os(Linux)\nstruct A {\n  func f() { } }\n  ${rest}}\n#endif\n`,
    `struct A {\n  func f() { } }\n  ${rest}  static func g() {}\n}\n`,
    `struct A {\n  func f() { } }\n  ${rest}  init(x: Int) { }\n}\n`,
  ]) {
    const f = await facts(code);
    assert.ok(!f.declarations.some((d) => d.key === 'Style'), code);
    assert.ok(f.unseen.includes('Style'), code);
  }
});

test('an error in a body with its braces in order takes nothing from what stands before it', async () => {
  const f = await facts('struct A {}\nstruct B {}\nstruct C { struct In {}; func f( { } }\n');
  assert.deepEqual(f.declarations.map((d) => d.key), ['A', 'B', 'C', 'C+In']);
});

test('what a damaged body declares after the error may belong elsewhere', async () => {
  const code = 'extension A {\n  struct Own {}\n  func f() { }\nextension B {\n  struct Inner {}\n}\n';
  const f = await facts(code);
  assert.deepEqual(f.declarations.map((d) => d.key), ['extension A+Own']);
  assert.ok(f.unseen.includes('Inner'));
  assert.equal(await beside(code, 'Inner', { use: 'struct A {}\nstruct B {}\n', within: 'B' }), 'unfollowed');
  assert.equal(await beside(code, 'Inner', { use: 'struct A {}\nstruct B {}\n', within: 'A' }), 'unfollowed');
});

test('an extension without an error keeps its types after an error of the file', async () => {
  const f = await facts('%%%\nextension A { struct In {}; func g() {} }\n');
  assert.deepEqual(shown(f.declarations), ['extension A+In struct internal']);
  assert.deepEqual(members(f.extensions[0].members), ['g:func:internal']);
});

test('after a closing brace too many in a type of a type, the types that follow are certain of neither', async () => {
  const f = await facts('struct A {\n  struct One {\n    func f() { } }\n    struct Two {}\n  }\n  struct Three {}\n}\n');
  assert.deepEqual(f.declarations.map((d) => d.key), ['A', 'A+One']);
  for (const name of ['Two', 'Three']) assert.ok(f.unseen.includes(name), name);
});

test('after a closing brace too few a type may read as part of the one beside it', async () => {
  const f = await facts('struct A {\n  enum One { case a }\n  struct Two { func f() { }\n  struct Three {}\n}\nstruct B {}\n');
  assert.deepEqual(f.declarations.map((d) => d.key), ['A', 'A+One']);
  for (const name of ['Two', 'Three', 'B']) assert.ok(f.unseen.includes(name) && f.declarations[0].unseen.includes(name), name);
  const sound = await facts('extension Q { struct One { var a: Int { 0 } }; struct Two {} }\nstruct A {\n  func f() {\n}\n');
  assert.deepEqual(sound.declarations.map((d) => d.key), ['extension Q+One', 'extension Q+Two', 'A']);
});

test('an error with its braces in order leaves the types of the body in their place', async () => {
  const f = await facts('struct A {\n  func f() { mutate { &b } }\n  struct N {}\n}\nstruct B {}\n');
  assert.equal(f.damaged, true);
  assert.deepEqual(f.declarations.map((d) => d.key), ['A', 'A+N']);
});

test('a name after a keyword cut short is possible, one that is only used is not, and a name need not be of letters', async () => {
  const f = await facts('let a = 1\nclas Third: Base {\n  func f() {}\n}\nprot Named where Self: Q {}\nextension Used { func g(_ x: any Other) -> Bool { x is Third } }\nstruct 🚀 {}\n%%\n');
  assert.equal(f.damaged, true);
  for (const name of ['Third', 'Named', '🚀']) assert.ok(f.unseen.includes(name), name);
  for (const name of ['Used', 'Other', 'Base', 'Bool', 'Q']) assert.ok(!f.unseen.includes(name), name);
});

test('a word before a name in a comment or in a string closed on its line is no keyword cut short, one anywhere else is', async () => {
  const error = '%%\n';
  const unseen = async (text) => (await facts(text + error)).unseen;
  assert.ok(!(await unseen('// it is not Sendable: wrap it\n/* nor Codable: a\n nor Hashable: b */\nlet a = "is not Equatable: b"\n')).some((name) => /able$/.test(name)));
  assert.ok((await unseen('let a = """\n  stru Order: Base {\n  """\n')).includes('Order'), 'a string over several lines may be one nobody closed');
  assert.ok((await facts('let a = "abc; stru Order: Base { }\nlet b = 1\n')).unseen.includes('Order'), 'in a string left open on its line');
  assert.ok((await unseen('/* a */ stru Order: Base { } // b\n')).includes('Order'), 'beside a comment');
  assert.ok((await unseen('// struct Hidden: Base {}\nlet a = "enum Told"\n')).includes('Hidden'), 'a whole keyword counts everywhere');
});

test('in an extension the types Self must be are searched, on the text of the files', async () => {
  const texts = { 'Package.swift': 'let package = Package(name: "p", targets: [.target(name: "App")])\n', 'Sources/App/Q.swift': 'protocol Q {}\nextension Q { typealias Foo = Int }\n', 'Sources/App/Top.swift': 'struct Foo {}\n', 'Sources/App/P.swift': 'protocol P {}\nextension P where Self: Q {}\nextension P {}\n' };
  const records = new Map();
  for (const [file, text] of Object.entries(texts)) records.set(file, await facts(text));
  const l = makeSwiftLookup(records, makeSwiftModules(listedFileView(Object.keys(texts), (f) => texts[f])));
  assert.deepEqual(['extension P where Q', 'extension P'].map((within) => l.resolve('Foo', 'swift-type', 'Sources/App/P.swift', within)), [{ files: ['Sources/App/Q.swift'] }, { files: ['Sources/App/Top.swift'] }]);
});

test('a string nobody closed hides no declaration', async () => {
  const code = 'struct A {}\nlet s = """\n x\nstruct B {}\nmacro m() = #externalMacro(module: "M", type: "T")\n';
  const f = await facts(code);
  for (const name of ['B', 'm']) assert.ok(f.unseen.includes(name), name);
  assert.equal(await beside(code, 'B'), 'unfollowed');
});

test('half a declaration is read without a fault, and declares no empty name', async () => {
  const halves = ['typealias', 'typealias A', 'typealias A =', 'struct', 'struct { struct N {} }', 'enum E { case }', 'func', 'let', 'var =', 'let (a, ) = 1', 'import', 'import class', 'import A.', 'extension', 'extension {}', 'protocol P { associatedtype }', 'macro', '@Foo( struct S {}', 'struct S<T', '#if', '#elseif false', 'struct S:'];
  for (const half of halves) {
    for (const code of [half, `struct Z {}\n${half}\nstruct Y {}\n`, `func f() {\n  ${half}\n}\n`]) {
      const f = await facts(code);
      assert.ok(!f.declarations.some((d) => d.members.some((m) => m.name === '')) && !f.unseen.includes(''), code);
    }
  }
});

test('nothing is taken from under an error, an extension neither', async () => {
  const f = await facts('extension A { struct Z {} }\n<<<<<<< HEAD\n=======\n>>>>>>> branch\nextension A { struct Y {} }\n');
  assert.deepEqual(f.declarations.map((d) => d.key), ['extension A+Y']);
  assert.ok(f.unseen.includes('Z'));
});

test('a name after an error is possible with every other name of its declaration, and after an error in its own head', async () => {
  const f = await facts('struct A {}\nvar %% x = 1\nlet V = 1, (W, _) = (2, 3)\nstruct B { enum E { case c } }\n');
  assert.deepEqual(f.declarations.map((d) => d.key), ['A']);
  for (const name of ['x', 'V', 'W', 'B', 'E']) assert.ok(f.unseen.includes(name), name);
});

test('a missing token is an error like any other', async () => {
  const f = await facts('struct A<T { }\nstruct B {}\n');
  assert.equal(f.damaged, true);
  assert.deepEqual(f.declarations.map((d) => d.key), ['A']);
});

test('braces in order, or inside a body, in the text of an error take nothing from what stands before it', async () => {
  for (const last of ['init() { }\n', 'struct C { func f() { g(a, } }\n', 'struct C { func `x\nextension D { enum E { case a } }\n']) {
    const f = await facts(`struct A {}\nstruct B {}\n${last}`);
    assert.equal(f.damaged, true);
    assert.deepEqual(f.declarations.map((d) => d.key).filter((k) => k !== 'C'), ['A', 'B'], last);
  }
});

/** The record and the steps taken for it. */
const counted = (code) => withParsedFile('A.swift', code, (tree) => {
  let steps = 0;
  const record = swiftFileFacts(tree.rootNode, lineReader(code), (n = 1) => (steps += n));
  return { record, steps };
});

const bulk = (bytes) => {
  let code = '';
  for (let i = 0; code.length < bytes; i++) code += `public extension T${i % 7} { struct N${i} { var a = 0; func f() { let x = { y in y } } } }\n`;
  return code;
};

test('a file of 1 MB takes work in proportion to its size', async () => {
  const half = await counted(bulk(500_000));
  const whole = await counted(bulk(1_000_000));
  assert.equal(whole.record.damaged, false);
  assert.ok(whole.record.declarations.length > 9000);
  assert.ok(whole.steps < 2.2 * half.steps, `${half.steps} then ${whole.steps}`);
  assert.ok(whole.steps < 1_000_000, String(whole.steps));
});

test('5000 closures one inside another are read without recursion, in proportion to their number', async () => {
  const nest = (n) => `func f() {\n${'{ '.repeat(n)}struct X {}${' }'.repeat(n)}\n}\n`;
  const half = await counted(nest(2500));
  const whole = await counted(nest(5000));
  assert.deepEqual(whole.record.declarations.map((d) => d.key), ['f', 'local 2+X']);
  assert.ok(whole.steps < 2.2 * half.steps, `${half.steps} then ${whole.steps}`);
});

test('types one inside another in a file with a brace too many cost work in proportion to their number', async () => {
  const nest = (n) => `${'struct A { '.repeat(n)}${'} '.repeat(n)}}\n`;
  const half = await counted(nest(1000));
  const whole = await counted(nest(2000));
  assert.ok(whole.steps < 2.2 * half.steps, `${half.steps} then ${whole.steps}`);
});

test('damaged types one inside another cost no more than their text a few times over', async () => {
  const nest = (n) => `${'struct A { '.repeat(n)}func f( { } ${'} '.repeat(n)}\n`;
  const half = await counted(nest(200));
  const whole = await counted(nest(400));
  assert.ok(whole.steps < 3 * half.steps, `${half.steps} then ${whole.steps}`);
  assert.equal(whole.record.damaged, true);
});

test('a member of the type itself is written apart from a member of a value', async () => {
  const f = await facts('class S { static var a = 0; var a2 = 0; class func b() {}; func c() {}; static let d = 1 }\nenum E { case x; static func y() {} }\nstruct B {\n#if X\n  var z: Int { 0 }\n#else\n  static var z: Int { 0 }\n#endif\n}\n');
  assert.deepEqual(f.declarations.map((d) => d.members.filter((m) => m.static).map((m) => m.name)), [['a', 'b', 'd'], ['y'], ['z']]);
  assert.deepEqual(f.declarations[2].members.map((m) => m.static), [undefined, true]);
});

const nest = (n, inner = '') => `${Array.from({ length: n }, (_, i) => `struct T${i} {\n`).join('')}${inner}${'}\n'.repeat(n)}`;
const path = (n) => Array.from({ length: n }, (_, i) => `T${i}`).join('+');

test('types are declared 64 deep, and what a deeper one may declare is only possible', async () => {
  const at = await facts(nest(64));
  assert.equal(at.declarations.length, 64);
  assert.equal(at.declarations[63].key, path(64));
  assert.equal(at.damaged, false);
  assert.deepEqual(at.unseen, []);
  const past = await facts(nest(66, 'func deep() {}\n'));
  assert.equal(past.declarations.length, 64);
  assert.equal(past.damaged, true);
  assert.deepEqual([...past.unseen].sort(), ['T64', 'T65', 'deep']);
});

test('a use in a type deeper than that stands in the last one that counts', async () => {
  const code = nest(70, 'let a: Order\n');
  const found = await withParsedFile('A.swift', code, (tree) => swiftExtractor.uses(parsedFile('A.swift', code, tree, 'swift')));
  assert.deepEqual(found.map((u) => u.candidates[0].within), [path(64)]);
});

test('types nested without end are read in proportion to their number', async () => {
  const run = (n) => () => {
    const code = `${'struct S {\n'.repeat(n)}let a: Order\n${'}\n'.repeat(n)}`;
    return withParsedFile('A.swift', code, (tree) => work(() => swiftExtractor.uses(parsedFile('A.swift', code, tree, 'swift')).length + swiftFileFacts(tree.rootNode, lineReader(code)).declarations.length));
  };
  await assertLinear(run(500), run(4000));
});

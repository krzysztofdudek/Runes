// The uses of one Swift file, form by form of "What is a use" and "No use" in docs/languages/swift.md. Which names a file binds by itself was read off swiftc (-dump-ast shows the declaration a name goes to).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { swiftExtractor } from '../../../dist/relations/extractors/swift.mjs';
import { swiftUses } from '../../../dist/relations/extractors/swift-uses.mjs';
import { lineReader } from '../../../dist/relations/extractors/lines.mjs';
import { withinTreeSteps } from '../../helpers/work.mjs';

const read = (code) => withParsedFile('A.swift', code, (tree) => swiftExtractor.uses(parsedFile('A.swift', code, tree, 'swift')));

/** `line form specifier` of each use, ` in <within>` where it stands in a type. The `swift-` of a form is left out. */
async function uses(code) {
  return (await read(code)).map(({ candidates, line }) => {
    assert.equal(candidates.length, 1, 'one candidate');
    const { kind, specifier, callForm, within } = candidates[0];
    assert.equal(kind, 'path');
    return `${line} ${callForm.slice(6)} ${specifier}${within ? ` in ${within}` : ''}`;
  });
}

/** The names used in an expression, in the order met. */
const values = async (code) => (await uses(code)).filter((u) => u.split(' ')[1] === 'value').map((u) => u.split(' ')[2]);
const names = async (code) => [...new Set((await uses(code)).map((u) => u.split(' ')[2]))].sort();

test('a type in the place of a type, in every such place', async () => {
  assert.deepEqual(await uses(`let a: A
let b: [B] = []
let c: [K: V]? = nil
let d: any P
func f(_ e: E) throws(Err) -> some Q {}
class G: H, I & J {}
func g<T: U>(x: T) where T: W {}
let h: X<Y, Z> = x
func k() { _ = y as? Aa; _ = y is Bb; _ = y as! Cc }
let m: (Dd) -> Ee
let n: Ff.Type
struct S: ~Copyable {}
`), [
    '1 type A', '2 type B', '3 type K', '3 type V', '4 type P', '5 type E', '5 type Err', '5 type Q',
    '6 type H', '6 type I', '6 type J', '7 type U in ', '7 type W', '8 type X', '8 type Y', '8 type Z',
    '9 type Aa', '9 type Bb', '9 type Cc', '10 type Dd', '10 type Ee', '11 type Ff', '12 type Copyable',
  ].map((u) => u.replace(/ in $/, '')));
});

test('each further name of a dotted one is a use of its own, a module selector stands before every one', async () => {
  assert.deepEqual(await uses('let a: Outer.Inner.Deep\nlet b: M::A.B\nlet c: X<Y>.Z\n'), [
    '1 type Outer', '1 type Outer.Inner', '1 type Outer.Inner.Deep', '2 type M::A', '2 type M::A.B', '3 type X', '3 type X.Z', '3 type Y',
  ]);
  assert.deepEqual(await uses('let c: [Order].Row\n'), ['1 type Swift.Array.Row', '1 type Order']);
  assert.deepEqual(await uses('let c: (Outer).Inner\nlet d: (Outer)\nlet e: Order?.Row\n'), ['1 type Outer', '1 type Outer.Inner', '2 type Outer', '3 type Swift.Optional.Row', '3 type Order']);
});

test('a raw name in small letters is a name in the place of a type, and in an expression it reads as a value', async () => {
  assert.deepEqual(await uses('let a: `two words`? = nil\nlet b = `two words`()\nlet c: `Two Words`? = nil\nlet d = `Two Words`()\n'), ['1 type two\\ words', '3 type Two\\ Words', '4 value Two\\ Words']);
});

test('a capitalised name that begins an expression', async () => {
  assert.deepEqual(await uses(`let a = Order()
let b = Order.shared.count
let c = Order.self
func f(_ p: X) { switch p { case Part.list(let n): break; case Kind.a: break } }
let d = \\Order.id
let e = #selector(Order.f)
let g = [Order]() + [Key: Value]()
let h = Optional<Item>.none
let i = Outer.Inner.make()
let j = M::Order.x
let k = Order?.none
`), [
    '1 value Order', '2 value Order', '2 value Order.shared', '3 value Order', '3 value Order.self',
    '4 type X', '4 value Part', '4 value Part.list', '4 value Kind', '4 value Kind.a',
    '5 key-path Order', '5 key-path Order.id', '6 macro selector', '6 value Order', '6 value Order.f',
    '7 value Order', '7 value Key', '7 value Value',
    '8 value Optional', '8 value Optional.none', '8 type Item', '9 value Outer', '9 value Outer.Inner', '9 value Outer.Inner.make',
    '10 value M::Order', '10 value M::Order.x', '11 value Order',
  ]);
});

test('a dotted name behind Self in a pattern, a key path and a longer type; a place in a tuple ends a name', async () => {
  assert.deepEqual(await uses('struct S { func f(x: Self.Row.Deep) { switch x { case Self.a(let b): break; case Kit::Part.c: break }; _ = \\Self.total; _ = \\Self.Row.y } }\n'), ['1 type Self.Row in S', '1 type Self.Row.Deep in S', '1 value Self.a in S', '1 value Kit::Part in S', '1 value Kit::Part.c in S', '1 key-path Self.total in S', '1 key-path Self.Row in S', '1 key-path Self.Row.y in S']);
  assert.deepEqual(await uses('let a = Order.Pair.0.Deep\nlet b = \\Order.[0].Deep\n'), ['1 value Order', '1 value Order.Pair', '2 key-path Order']);
});

test('Self.x is read as a use, in an expression and in the place of a type, Self and self are not', async () => {
  assert.deepEqual(await uses(`struct S {
  func f() {
    _ = Self.empty
    _ = Self.Row()
    var z: Self.Row
    _ = Self()
    _ = self.total
    _ = total
    _ = self
  }
  var me: Self
}
`), ['3 value Self.empty in S', '4 value Self.Row in S', '5 type Self.Row in S']);
});

test('extension, attribute, macro, externalMacro', async () => {
  assert.deepEqual(await uses(`extension Order {}
extension API.V2: P where Element == Row {}
extension [Line] {}
extension Line? {}
@Kept @Kit.Kept(k: V.self) @AddInit var a = 0
let s = #stringify(Foo.x)
macro m() = #externalMacro(module: "Mod", type: "Impl")
#Preview { OrderView() }
`), [
    '1 extended Order', '2 extended API', '2 extended API.V2', '2 type P', '2 type Element in extension API.V2', '2 type Row in extension API.V2',
    '3 type Line', '4 type Line',
    '5 attribute Kept', '5 attribute Kit', '5 attribute Kit.Kept', '5 value V', '5 value V.self', '5 attribute AddInit',
    '6 macro stringify', '6 value Foo', '6 value Foo.x', '7 declaration Mod.Impl', '8 macro Preview', '8 value OrderView',
  ]);
});

test('a macro with a module selector is asked in that module, an external one only by two plain strings', async () => {
  assert.deepEqual(await uses('let a = #Kit::stringify(1) + #Kit::`default`()\n'), ['1 macro Kit::stringify', '1 macro Kit::default']);
  assert.deepEqual(await uses(`macro a() = #externalMacro(module: "Mod", type: name)
macro b() = #externalMacro(module: "M\\(1)", type: "T")
macro c() = #externalMacro(module: "", type: "T")
macro d() = #externalMacro(type: "T", module: "Mod")
macro e() = #externalMacro("Mod", "T")
macro f() = #externalMacro(module: "Mod", type: "\\(name)")
`), ['4 declaration Mod.T']);
});

test('the environment of SwiftUI by its key path', async () => {
  assert.deepEqual(await uses(`@Environment(\\.act) var a
@SwiftUI.Environment(\\.other.deep) var b
func f() { view.environment(\\.act, 1).transformEnvironment(\\.more) { v in } }
func g() { view.padding(\\.nothing); environment(\\.bare, 1) }
@Environment(Model.self) var m
@Environment(\\EnvironmentValues.act) var n
@Query(\\.act) var q
func h() { view.environment(\\.self, 1).environment(act).environment(\\.[0], 1) }
`), [
    '1 attribute Environment', '1 environment act', '2 attribute SwiftUI', '2 attribute SwiftUI.Environment', '2 environment other',
    '3 environment more', '3 environment act', '5 attribute Environment', '5 value Model', '5 value Model.self',
    '6 attribute Environment', '6 key-path EnvironmentValues', '6 key-path EnvironmentValues.act', '7 attribute Query',
  ]);
});

test('within says the types around, an extension and a local type among them', async () => {
  assert.deepEqual(await uses(`struct Card {
  struct Found { var p: Place }
  func f() {
    struct Row { let c: Cell }
  }
}
extension API.V2 {
  struct Req { let a: Arg }
}
@Wrap struct Top: Base { let v: Member }
@Wrap extension Top { @Wrap var w: Int; @Wrap struct Low: Base { @Wrap var x: Int } }
`), [
    '2 type Place in Card+Found', '4 type Cell in Card+local 4+Row', '7 extended API', '7 extended API.V2',
    '8 type Arg in extension API.V2+Req', '10 attribute Wrap', '10 type Base', '10 type Member in Top',
    '11 attribute Wrap', '11 extended Top', '11 attribute Wrap in extension Top', '11 type Int in extension Top', '11 type Base in extension Top', '11 attribute Wrap in extension Top+Low', '11 type Int in extension Top+Low',
  ]);
});

// Read off the compiler: `class G<T> where T: Base { class Base {} }` takes the `Base` of another file, the same in an extension or a protocol its own.
test('the type parameters and the where clause of a type stand outside it, those of a protocol, an extension and a function inside', async () => {
  assert.deepEqual(await uses(`struct Box<T: P>: Q where T: R {
  struct In<U: P2> where U: R2 {}
  func f<V: P3>() where V: R3 {}
  init<V: P4>(x: V) where V: R4 {}
}
protocol Walker: Visitor where Result == None {
  associatedtype Row: Held = Kind where Row: Kept
}
extension Box: Q2 where T: R5 {}
`), [
    '1 type P', '1 type Q', '1 type R', '2 type P2 in Box', '2 type R2 in Box', '3 type P3 in Box', '3 type R3 in Box', '4 type P4 in Box', '4 type R4 in Box',
    '6 type Visitor', '6 type Result in Walker', '6 type None in Walker', '7 type Held in Walker', '7 type Kind in Walker', '7 type Row in Walker', '7 type Kept in Walker',
    '9 extended Box', '9 type Q2', '9 type T in extension Box', '9 type R5 in extension Box',
  ]);
});

test('the projected value of a property wrapper is asked by the name of its property, and a member with a small letter ends the chain, in a key path too', async () => {
  assert.deepEqual(await uses('struct S { func f() { _ = Self.$total.count } }\nlet a = Order.$total.count\nlet b = Order.$Loud.Deep\nlet c = \\Order.$total.count\nlet d = \\Order.shared.Deep\n'), [
    '1 value Self.total in S', '2 value Order', '2 value Order.total', '3 value Order', '3 value Order.Loud', '4 key-path Order', '4 key-path Order.total', '5 key-path Order', '5 key-path Order.shared',
  ]);
});

test('what kind of a use each is', async () => {
  const kinds = async (code) => (await read(code)).map(({ kind, candidates: [{ specifier }] }) => `${kind} ${specifier}`);
  assert.deepEqual(await kinds('import A\nimport struct B.C\nclass D: E, F.G {}\nlet h: H<I>\nextension J: K {}\n@L var l = 1\n'), ['import A', 'import B.C', 'extends E', 'extends F', 'type-ref F.G', 'type-ref H', 'type-ref I', 'type-ref J', 'extends K', 'type-ref L']);
  assert.deepEqual(await kinds('let a = A()\nlet b = B.c()\nlet d = D.self\nlet e = M::E()\nlet f = f(F)\nlet g = g(M::G)\nlet h = M::H.i()\nlet j = J<K>()\nlet l = l(L<K>.m)\n'), ['construct A', 'type-ref B', 'type-ref B.c', 'type-ref D', 'type-ref D.self', 'construct M::E', 'type-ref F', 'type-ref M::G', 'type-ref M::H', 'type-ref M::H.i', 'construct J', 'type-ref K', 'type-ref L', 'type-ref L.m', 'type-ref K']);
  assert.deepEqual(await kinds('#a()\nmacro b() = #externalMacro(module: "M", type: "T")\nView().environment(\\.act, 1)\n'), ['call a', 'call M.T', 'type-ref act', 'construct View']);
});

test('the line is the line the name starts on', async () => {
  assert.deepEqual(await uses('let a = Order\n  .shared\n  .x\nlet b: Outer\n  .Inner\n'), ['1 value Order', '2 value Order.shared', '4 type Outer', '5 type Outer.Inner']);
});

test('one use for one name on one line', async () => {
  assert.deepEqual(await uses('func f(a: Order, b: Order) { _ = Order(); _ = Order() }\n'), ['1 type Order', '1 value Order']);
});

test('a small letter, a member behind a dot, a member of the value: no use', async () => {
  assert.deepEqual(await uses(`let a = makeOrder()
let b = order.total
let c: Int = .red
let d = .init(x)
let e = \\.name
let f = os.Logger.shared
struct S { var total = 0; func f() { _ = self.total; _ = total; _ = super.thing } }
`), ['3 type Int']);
  assert.deepEqual(await uses('infix operator +++: Order\nprecedencegroup Order { higherThan: Part }\nlet t: (_ Order: Int) -> (Part: Int, b: Int)\n'), ['3 type Int']);
});

test('conditions of #if, availability and the arguments of the language\'s own attributes: no use', async () => {
  assert.deepEqual(await uses(`#if os(Linux) && canImport(Foundation) && DEBUG
#elseif Swift
#endif
@_spi(Secret) @available(macOS 14, iOS 17, *) @objc(Name) func f() {
  if #available(iOS 17, Windows 1, *) {}
}
@_documentation(visibility: internal) struct S {}
`), []);
});

test('the condition of #if among the cases of a switch and after a value: no use', async () => {
  assert.deepEqual(await uses('func f() { switch x {\n#if canImport(Security)\ncase A.b: break\n#elseif Swift\ncase C.d: break\n#endif\ndefault: break } }\n'), ['3 value A', '3 value A.b', '5 value C', '5 value C.d']);
  assert.deepEqual(await uses('let v = view\n#if canImport(UIKit)\n  .a(B.c)\n#endif\n'), ['3 value B', '3 value B.c']);
  assert.deepEqual(await uses('func f() { switch x {\n#if false\ncase A.b: break\n#else\ncase C.d: break\n#endif\ndefault: break } }\n'), ['5 value C', '5 value C.d']);
  assert.deepEqual(await uses('func f() { switch x {\n#if DEBUG\ncase A.b: break\n#elseif false\ncase C.d: break\n#elseif LINUX\ncase E.f: break\n#endif\ndefault: break } }\n'), ['3 value A', '3 value A.b', '7 value E', '7 value E.f']);
  assert.deepEqual(await uses('let v = view\n#if false\n  .a(B.c)\n#else\n  .a(D.e)\n#endif\n'), ['5 value D', '5 value D.e']);
});

test('a dead branch is not read, both branches of any other #if are', async () => {
  assert.deepEqual(await uses('#if false\nlet a: A\n#else\nlet b: B\n#endif\n#if DEBUG\nlet c: C\n#else\nlet d: D\n#endif\n'), ['4 type B', '7 type C', '9 type D']);
});

test('labels, comments, strings and regular expressions: no use, what \\( ) holds is code', async () => {
  assert.deepEqual(await uses(`// Order()
/* let a: Order */
let s = "Order() \\(Inside.value) Order.self"
let r = /Order.shared/
let m = """
  Order()
  """
func f() { g(Order: 1); _ = (Order: 2, Other: 3); g(Order:other:); switch x { case .a(Order: let y): break } }
enum E { case a(Order: Int) }
Label: for i in xs { break Label }
`), ['3 value Inside', '3 value Inside.value', '9 type Int in E']);
});

test('a type parameter hides a type and a value, in all of its declaration', async () => {
  assert.deepEqual(await uses(`struct Box<T: P> where T: Q {
  var a: T
  func f<U>(_ u: U) -> (T, U) where U: R { T.self; U.self }
  struct In { var t: T }
}
func g<each V, let N: Int>(_ v: repeat each V) -> InlineArray<N, Int> {}
struct M { subscript<W>(x: W) -> W { W.self; return x } }
typealias A<X> = Set<X>
enum E<Y> { case a(Y) }
extension Box where Y: Z {}
let out: T
`), [
    '1 type P', '1 type Q', '3 type R in Box', '6 type Int', '6 type InlineArray', '8 type Set', '10 extended Box', '10 type Y in extension Box', '10 type Z in extension Box', '11 type T',
  ]);
});

test('a type declared in a function hides, a function hides in expressions alone, and both only in their block', async () => {
  assert.deepEqual(await uses(`func f() {
  _ = Local()
  struct Local {}
  let x: Local.Inner
  typealias Alias = Int
  let y: Alias
  func Helper() {}
  _ = Helper()
  let z: Helper
}
func g() { let a: Local; _ = Helper(); let b: Alias }
`), ['5 type Int', '9 type Helper', '11 type Local', '11 value Helper', '11 type Alias']);
});

const EVERY_BINDING = [
  ['a parameter without a label', 'func f(Order: Int) { _ = Order.x }'],
  ['a parameter behind a label', 'func f(of Order: Int) { _ = Order.x }'],
  ['a parameter behind _', 'func f(_ Order: Int) { _ = Order.x }'],
  ['a parameter of an initialiser and of a subscript', 'struct S { init(Order: Int) { _ = Order }; subscript(Part: Int) -> Int { Part } }'],
  ['a closure parameter in brackets', 'let c = { (Order) in Order.x }'],
  ['a closure parameter with a type', 'let c = { (Order: Int, of Part: Int) -> Int in Order + Part }'],
  ['closure parameters without brackets', 'let c = { Order, Part in Order.x + Part.y }'],
  ['a captured name', 'let c = { [Order = make(), weak Part] in Order.x + Part.y }'],
  ['a constant and a variable', 'func f() { let Order = 1; var (Part, x) = (2, 3); _ = Order + Part }'],
  ['if let', 'func f() { if let Order = x { _ = Order.y } }'],
  ['if let in a value', 'let v = if let Order = x { Order.y } else { 0 }'],
  ['if let short', 'func f() { if let Order { _ = Order.y } }'],
  ['while let', 'func f() { while let Order = x { _ = Order.y } }'],
  ['guard let', 'func f() { guard let Order = x else { return }; _ = Order.y }'],
  ['guard case', 'func f() { guard case .a(let Order) = x else { return }; _ = Order.y }'],
  ['for', 'func f() { for Order in xs where Order.ok { _ = Order.y } }'],
  ['for over a tuple', 'func f() { for (Order, Part?) in xs { _ = Order.y + Part.y } }'],
  ['for case let', 'func f() { for case let Order? in xs { _ = Order.y } }'],
  ['case let in a switch', 'func f() { switch x { case .a(let Order) where Order.ok: _ = Order.y; default: break } }'],
  ['let case in a switch', 'func f() { switch x { case let .a(Order, (Part, _)): _ = Order.y + Part.y; default: break } }'],
  ['case let as', 'func f() { switch x { case let Order as Int: _ = Order.y; default: break } }'],
  ['if case let', 'func f() { if case .some(let Order) = x { _ = Order.y } }'],
  ['catch', 'func f() { do {} catch let Order { _ = Order.y } }'],
  ['catch with a pattern', 'func f() { do {} catch E.bad(let Order) { _ = Order.y } }'],
  ['a setter', 'struct S { var v: Int { get { 0 } set(Order) { _ = Order.y } } }'],
  ['an observer', 'struct S { var v = 0 { didSet(Order) { _ = Order.y } } }'],
  ['the names of a property wrapper on a parameter', 'func f(@Kept Order: Int, @Kept of Part: Int) { _ = _Order.y + _Part.y + $Order.y }', /^_?(Order|Part)/],
  ['the names of a property wrapper on a closure parameter', 'let c = { (@Kept Order: Int) in _Order.y }', /^_?Order/],
  ['a projected value as a closure parameter', 'let c = { $Order in Order.y + _Order.y + $Order.y }', /^_?Order/],
  ['a projected value as a closure parameter in brackets', 'let c = { ($Order: Kept<Int>) in Order.y + _Order.y }', /^_?Order/],
  ['the names of a property wrapper on a variable', 'func f() { @Kept var Order = 1; _ = _Order.y }', /^_?Order/],
  ['the storage of a wrapped property', 'struct S { @Kept var Order = 1; func f() { _ = _Order.y } }', /^_Order/],
  ['a parameter of a macro, in its definition', 'macro a(_ Order: Int, of Part: Int) -> Int = #b(Order, Part.y)'],
  ['a constant in one branch of #if', 'func f() {\n#if DEBUG\n  let Order = 1\n#else\n  let Order = 2\n#endif\n  _ = Order.y\n}'],
  ['a constant read by an error', 'func f() { let Order = 1; let x: @ = Order.y; _ = Order.y }'],
  ['the outer of two bindings, after the inner one', 'func f(Order: Int) { if let Order = x { _ = Order.y }; run { Order in _ = Order.y }; _ = Order.y }'],
  ['a member of a type in a function', 'func f(Part: Int) { struct S { let Order = 1 }; _ = Part.y }', /^Part/],
  ['a function in a function', 'func f() { func Order() {}; Order() }'],
  ['a binding used in a closure inside', 'func f(Order: Int) { run { _ = Order.y } }'],
];

test('a name the file binds itself is no use', async () => {
  for (const [how, code, own = /^(Order|Part)\b/] of EVERY_BINDING) {
    const used = await values(code);
    assert.deepEqual(used.filter((n) => own.test(n)), [], `${how}: ${code}`);
  }
});

test('a name a pattern binds is no use, at the top of a file too', async () => {
  assert.deepEqual(await uses('if let (Order, Part) = x {}\nfor case (Order, let Part) in xs {}\n'), ['2 value Order']);
  assert.deepEqual(await uses('let (Order, Part) = (1, 2)\nfor (Order, Part) in xs {}\nif let Order = x {}\n'), []);
});

test('outside the span of a binding the name is a use again', async () => {
  const still = [
    'func f(Order: Int) {}\nfunc g() { _ = Order.y }',
    'func f() { if let Order = Order.load() { } }',
    'func f() { if let Order = x { } else { _ = Order.y } }',
    'func f() { if let Order = x { }; _ = Order.y }',
    'func f() { guard let x = Order.load() else { return } }',
    'func f() { for Order in Order.all { } }',
    'func f() { for x in xs { let Order = 1 }; _ = Order.y }',
    'func f() { let c = { [x = Order.shared] in x } }',
    'func f() { switch x { case .a(let Order): break; case Order.b: break } }',
    'func f(x: Order) {}\nfunc g(Order: Int = 0, b: Int = Order.zero) {}',
    'struct S { let Order = 1 }\nfunc g() { _ = Order.y }',
    'let Order = 1\nfunc g() { _ = Order.y }',
    'func f() { if case .a(Order) = x { } }',
    'func f() { if case .a(Order.b, let y) = x { _ = Order.y } }',
    'func f() { switch x { case (Order, let y): break } }',
    'func f() { switch x { case let .a(Order: y): _ = Order.y } }',
    'func f() { switch x { case let (.Order(y), z): _ = Order.y } }',
    'func f() { switch x { case let (y as (Order: Int, b: Int), z): _ = Order.y } }',
    'func f() { run { let Order = 1 }; _ = Order.y }',
    'func f() { struct S { let Order = 1 }; _ = Order.y }',
    'func f() { if xs.allSatisfy({ if case .a(let Order) = $0 { true } else { false } }) { _ = Order.y } }',
    'let c = { (x: Int) -> Order in Order() }',
    'func f() { for x in xs { Order() } }',
    'func f() { for x in Order { } }',
    'func f(Order: Int) { _ = Kit::Order.y }',
    'func f(Order: Int) { switch x { case Kit::Order.a: break } }',
    'func f(_Order: Int) { let Order = 1 }\nfunc g() { @Kept var Part = 1; _ = Order.y }',
    'func f() { do { let Order = 1 }; _ = Order.y }',
  ];
  for (const code of still) assert.ok((await values(code)).some((n) => /^(Kit::)?Order/.test(n)), code);
});

test('what a pattern names and does not bind is a use after it', async () => {
  const after = async (code) => (await uses(code)).filter((u) => u.startsWith('2 value')).length;
  for (const [code, found] of [
    ['func f() { if case .a(Order) = x {\n Order.y } }', 2],
    ['func f() { if case .a(let Order) = x {\n Order.y } }', 0],
    ['func f() { if case let .a(Order.b) = x {\n Order.y } }', 2],
    ['func f() { switch x { case .a(Order.b, let y):\n Order.y } }', 2],
    ['func f() { switch x { case let .a(Order: y):\n Order.y } }', 2],
    ['func f() { switch x { case let (y as (Order: Int, b: Int), z):\n Order.y } }', 2],
    ['func f() { if xs.allSatisfy({ if case .a(let Order) = $0 { true } else { false } }) {\n Order.y } }', 2],
    ['func f() { if ({ if case .a(let Order) = x { true } else { false } })() {\n Order.y } }', 2],
    ['func f() { for case (Order, let x) in xs {\n Order.y } }', 2],
    ['func f() { switch x { case 1: let Order = 1; default:\n Order.y } }', 2],
    ['func f() { switch x { case 1: let Order = 1;\n Order.y; default: break } }', 0],
  ]) assert.equal(await after(code), found, code);
});

test('a name in a pattern, a condition, a captured value and a key path is read once and as an expression', async () => {
  for (const [code, found] of [
    ['func f() { switch x { case Outer.Part.list(let n): break } }', ['1 value Outer', '1 value Outer.Part', '1 value Outer.Part.list']],
    ['func f() { switch x { case Order: break } }', ['1 value Order']],
    ['func f() { for x in xs where Order.ok(x) {} }', ['1 value Order', '1 value Order.ok']],
    ['let c = { [x = Order] in x }', ['1 value Order']],
    ['let k = \\Outer.Inner.x', ['1 key-path Outer', '1 key-path Outer.Inner', '1 key-path Outer.Inner.x']],
    ['let k = \\[Order].count', ['1 type Order']],
    ['func f() { enum Order { case a }; switch x { case Order.a: break }; _ = \\Order.id }', []],
    ['func f<Order>() { struct S<Order> {}; struct T<Order> {}; _ = Order.self }', []],
    ['func f() { func g<Order>() {}; do { func h<Order>() {} }; _ = Order.self }', ['1 value Order', '1 value Order.self']],
    ['struct Box<T> { let a: Kit::T }', ['1 type Kit::T in Box']],
  ]) assert.deepEqual(await uses(code), found, code);
});

test('a name of a property wrapper is hidden only where there is one', async () => {
  for (const code of ['func f(Order: Int) { _ = _Order.y }', 'func f() { var Order = 1; _ = _Order.y }', 'let c = { Order in _Order.y }']) assert.deepEqual(await values(code), ['_Order', '_Order.y'], code);
});

test('a value hides nothing in the place of a type', async () => {
  assert.deepEqual(await names('func f(Order: Order) { let Part = 1; let p: Part }'), ['Order', 'Part']);
});

test('what an error holds is not read', async () => {
  assert.deepEqual(await uses('let a: A\nfunc f() { let x: @ = }\n').then((found) => found[0]), '1 type A');
  assert.ok(!(await names('func f(x: sending @escaping () -> B) {}\nfunc g(y: nonisolated(nonsending) @escaping () -> C) {}\n')).includes('escaping'));
});

/** The uses of `code`, and the steps taken for them. */
const counted = (code) => withParsedFile('A.swift', code, (tree) => {
  let steps = 0;
  const found = swiftUses(tree.rootNode, lineReader(code), () => (steps += 1));
  return { found, steps };
});

test('a file of 1 MB is read in proportion to its size', async () => {
  const unit = 'struct S { let a: A; func f(x: B) -> C { let Y = D(x); return E.f(Y) } }\n';
  const times = Math.ceil((1 << 20) / unit.length);
  const half = await counted(unit.repeat(times >> 1));
  const whole = await counted(unit.repeat(times));
  assert.ok(whole.steps < 2.2 * half.steps, `${half.steps} then ${whole.steps}`);
  assert.ok(whole.found.length >= 5 * times);
});

test('5000 closures one inside another are read without recursion, in proportion to their number', async () => {
  const nest = (n) => `let a = ${'{ (x: A) in B.c(x)\n'.repeat(n)}${'}'.repeat(n)}\n`;
  const half = await counted(nest(2500));
  const whole = await counted(nest(5000));
  assert.ok(whole.steps < 2.2 * half.steps, `${half.steps} then ${whole.steps}`);
});

test('a chain of 10000 calls and one of 10000 members give a bounded number of uses', async () => {
  const calls = (n) => `let a = Order${'.a()'.repeat(n)}\n`;
  const half = await counted(calls(5000));
  const whole = await counted(calls(10000));
  assert.ok(whole.steps < 2.2 * half.steps, `${half.steps} then ${whole.steps}`);
  assert.equal(whole.found.length, 2);
  const members = await counted(`let a = A${'.B'.repeat(10000)}\nlet b: C${'.D'.repeat(10000)}\n`);
  assert.equal(members.found.length, 64);
});

test('2000 cases in one #if are read in proportion to their number', async () => {
  const code = (n) => `func f() { switch x {\n#if DEBUG\n${'case A.b: C.d\n'.repeat(n)}#endif\n} }\n`;
  const half = await counted(code(1000));
  const whole = await counted(code(2000));
  assert.ok(whole.steps < 2.2 * half.steps, `${half.steps} then ${whole.steps}`);
});

test('20000 constants of one function are read in proportion to their number, the accessors of the tree counted too', async () => {
  const locals = (n) => `func f() {\n${Array.from({ length: n }, (_, i) => `let A${i} = B(A${i - 1}, x: C.d)\n`).join('')}}\n`;
  const work = (n) => withParsedFile('A.swift', locals(n), (tree) => {
    let own = 0;
    const { value, steps } = withinTreeSteps(tree.rootNode, 100 * n, () => swiftUses(tree.rootNode, lineReader(locals(n)), () => (own += 1)));
    return { found: value.length, own, steps };
  });
  const half = await work(10000);
  const whole = await work(20000);
  assert.ok(whole.own < 2.2 * half.own && whole.steps < 2.2 * half.steps, `${JSON.stringify(half)} then ${JSON.stringify(whole)}`);
  assert.equal(whole.found, 3 * 20000 + 1);
});

test('`Self.self` is `Self` alone', async () => {
  assert.deepEqual(await uses('extension P { func f() { _ = "\\(Self.self)"; _ = Self.self.one; _ = Self.one } }\n'), ['1 extended P', '1 value Self.one in extension P']);
});

test('after `Type` a key path names a member of the type itself, and `\\Self.self` is `Self` alone', async () => {
  assert.deepEqual(await uses('let a = \\Order.Type.shared\nlet b = \\Kit.Order.Type.shared.x\nlet c = \\Order.`Type`.x\nextension P { func f() { _ = \\Self.Type.one; _ = \\Self.self; _ = \\Order.Type.self } }\n'), [
    '1 value Order', '1 value Order.shared', '2 value Kit', '2 value Kit.Order', '2 value Kit.Order.shared', '3 key-path Order', '3 key-path Order.Type', '3 key-path Order.Type.x',
    '4 extended P', '4 value Self.one in extension P', '4 value Order in extension P', '4 value Order.self in extension P',
  ]);
});

test('`#keyPath` and the `getter:` and `setter:` of `#selector` name a property of a value, and nothing else in brackets does', async () => {
  assert.deepEqual(await uses('let a = #keyPath(Order.total.deep)\nlet b = #selector(getter: Order.total)\nlet c = #selector(setter: Order.total)\nlet d = #selector(Order.f)\nlet e = #other(getter: Order.x)\nlet f = #keyPath(Order.total) + Order.name\n'), [
    '1 macro keyPath', '1 key-path Order', '1 key-path Order.total', '2 macro selector', '2 key-path Order', '2 key-path Order.total', '3 macro selector', '3 key-path Order', '3 key-path Order.total',
    '4 macro selector', '4 value Order', '4 value Order.f', '5 macro other', '5 value Order', '5 value Order.x', '6 macro keyPath', '6 key-path Order', '6 key-path Order.total', '6 value Order', '6 value Order.name',
  ]);
});

test('the first name of a longer path of the environment is the use, and the focused values have their own', async () => {
  assert.deepEqual(await uses('struct V { @Environment(\\.act.x) var a; @FocusedValue(\\.card) var b; @FocusedBinding(\\.card.name) var c }\nlet d = v.environment(\\.act?.y, 1)\nlet e = v.focusedValue(\\.card, 1)\nlet f = v.focusedSceneValue(\\.card[0].x, 1)\nlet g = v.other(\\.card, 1)\n'), [
    '1 attribute Environment in V', '1 environment act in V', '1 attribute FocusedValue in V', '1 environment FocusedValues.card in V', '1 attribute FocusedBinding in V',
    '2 environment act', '3 environment FocusedValues.card', '4 environment FocusedValues.card',
  ]);
});

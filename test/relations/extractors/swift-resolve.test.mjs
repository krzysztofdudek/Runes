// The order of lookup on records written by hand. The numbers are the cases of section 7 of the note on Swift's semantics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listedFileView } from '@chrisdudek/runes/relations';
import { makeSwiftLookup } from '../../../dist/relations/extractors/swift-resolve.mjs';
import { makeSwiftModules } from '../../../dist/relations/extractors/swift-modules-resolve.mjs';
import { decl, ext, record } from '../../helpers/swift-records.mjs';
import { assertLinear, counted } from '../../helpers/work.mjs';

const manifest = (targets, deps = []) => `// swift-tools-version:6.0\nimport PackageDescription\nlet package = Package(name: "p", dependencies: [${deps.map((d) => `.package(path: "${d}")`).join(', ')}], targets: [\n${targets.map((t) => `.target(name: "${t}")`).join(',\n')}\n])\n`;
const A = 'Sources/App/a/A.swift';
const B = 'Sources/App/b/B.swift';
const C = 'Sources/App/c/C.swift';
const D = 'Sources/App/d/D.swift';
const USE = 'Sources/App/use/Use.swift';
const CORE = 'Sources/Core/Core.swift';
const OTHER = 'Sources/Other/Other.swift';
const KIT = 'Sources/Kit/Kit.swift';
const NET = 'Sources/Net/Net.swift';
const TARGETS = ['App', 'Core', 'Other', 'Kit', 'Net'];

const imports = (...paths) => paths.map((path) => ({ path, attributes: [] }));
const importing = (...paths) => record([], [], { imports: imports(...paths) });
const exported = (path, kind) => ({ imports: [{ path, attributes: ['_exported'], ...(kind && { kind }) }] });
const scoped = (path, kind = 'struct') => ({ path, kind, attributes: [] });
const pub = (key, kind = 'struct', more = {}) => decl(key, kind, { access: 'public', ...more });

function lookup(entries, { manifests = { 'Package.swift': manifest(TARGETS) }, extra = [] } = {}) {
  const records = new Map(entries);
  const view = listedFileView([...records.keys(), ...extra, ...Object.keys(manifests)], (p) => manifests[p]);
  return makeSwiftLookup(records, makeSwiftModules(view));
}

const files = (...paths) => ({ files: paths.sort() });
const ambiguous = (...paths) => ({ ambiguous: paths.sort() });
const type = (l, written, file = USE, within = '') => l.resolve(written, 'swift-type', file, within);
const value = (l, written, file = USE, within = '') => l.resolve(written, 'swift-value', file, within);

test('step 1: a type parameter comes before a member, and a member before the file level', () => {
  const l = lookup([
    [A, record([decl('Item'), decl('Key')])],
    [B, record([decl('Box', 'struct', { params: ['Item'] })])],
    [C, record([decl('extension Box+Key')], [ext('Box')])],
    [USE, record()],
  ]);
  assert.deepEqual(type(l, 'Item', B, 'Box'), 'outside');
  assert.deepEqual(type(l, 'Item', C, 'extension Box'), 'outside');
  assert.deepEqual(type(l, 'Key', B, 'Box'), files(C));
  assert.deepEqual(type(l, 'Key'), files(A));
});

// Each answer below is that of swiftc 6.4.4, on the same declarations as text.
test('step 1: in an extension the types Self must be come after the extended type and before the module', () => {
  const l = lookup([
    [A, record([decl('Foo'), decl('Own'), decl('Deep'), decl('Mark'), decl('Bar')])],
    [B, record([decl('Q0', 'protocol'), decl('Q0+Deep', 'associatedtype'), decl('Q', 'protocol', { supers: ['Q0'], members: ['Bar'] }), decl('Q+Foo', 'associatedtype'), decl('Both', 'typealias', { alias: ['Q', 'R'] }), decl('R', 'protocol')])],
    [C, record([decl('Base', 'class'), decl('Base+Foo'), decl('K', 'class', { supers: ['Base', 'Marked'] }), decl('Marked', 'protocol'), decl('Marked+Mark', 'associatedtype')])],
    [USE, record([decl('P', 'protocol'), decl('P+Own', 'associatedtype')], [ext('P', { selfTypes: ['Q'] }), ext('P', { selfTypes: ['Both'] }), ext('P', { selfTypes: ['K'] }), ext('P'), ext('Sequence', { selfTypes: ['Q'] })])],
  ]);
  const at = (name, within) => type(l, name, USE, within);
  for (const within of ['extension P where Q', 'extension P where Both', 'extension Sequence where Q']) {
    assert.deepEqual(at('Foo', within), files(B), within);
    assert.deepEqual(at('Deep', within), files(B), 'what the protocol inherits');
    assert.deepEqual(value(l, 'Foo.x', USE, within), files(B));
    assert.deepEqual(value(l, 'Bar', USE, within), 'unfollowed', 'a member that is no type');
    assert.deepEqual(at('Self.Foo', within), files(B));
    assert.deepEqual(value(l, 'Self.Bar', USE, within), files(B));
  }
  assert.deepEqual(at('Own', 'extension P where Q'), files(USE));
  assert.deepEqual(at('Self.Own', 'extension P where Q'), files(USE));
  assert.deepEqual(at('Foo', 'extension P where K'), files(C), 'a superclass of the class');
  assert.deepEqual(at('Mark', 'extension P where K'), files(A), 'a protocol of the class is taken last');
  assert.deepEqual(value(l, 'Mark', USE, 'extension P where K'), files(C), 'and in an expression at once');
  assert.deepEqual(at('Foo', 'extension P'), files(A), 'another extension of the same file');
  assert.deepEqual(at('Bar', 'extension P where Q'), files(A));
});

test('step 1: a protocol of the class Self must be is searched after the modules', () => {
  const l = lookup([[A, record([decl('K', 'class', { supers: ['Q'] }), decl('Q', 'protocol'), decl('Q+Foo', 'associatedtype')])], [USE, record([decl('P', 'protocol')], [ext('P', { selfTypes: ['K'] })])]]);
  assert.deepEqual(type(l, 'Foo', USE, 'extension P where K'), files(A));
});

test('step 1: where the extended type and a type Self must be both have the name, an associated type is taken', () => {
  const l = lookup([
    [A, record([decl('Q', 'protocol'), decl('Q+Foo', 'associatedtype'), decl('Q+Bar', 'typealias', { alias: ['Int'] })])],
    [B, record([decl('P', 'protocol'), decl('P+Bar', 'associatedtype')])],
    [C, record([decl('extension P+Foo', 'typealias', { alias: ['Int'] })], [ext('P')])],
    [USE, record([], [ext('P', { selfTypes: ['Q'] })])],
  ]);
  const within = 'extension P where Q';
  for (const name of ['Foo', 'Self.Foo']) assert.deepEqual(type(l, name, USE, within), files(A), name);
  for (const name of ['Bar', 'Self.Bar']) assert.deepEqual(type(l, name, USE, within), files(B), name);
});

test('step 1: a class Self must be comes before every protocol for a bare name and after them for a name of Self, and one name of two protocols is not told', () => {
  const l = lookup([
    [A, record([decl('K', 'class', { supers: ['Q3'] }), decl('K+Foo'), decl('K+Only'), decl('K+Bar'), decl('Q3', 'protocol'), decl('Q3+Mark', 'associatedtype')])],
    [B, record([decl('Q', 'protocol'), decl('Q+Bar', 'typealias', { alias: ['Int'] }), decl('Q+Dup', 'typealias', { alias: ['Int'] }), decl('Q+Foo', 'associatedtype')])],
    [USE, record([decl('P', 'protocol'), decl('P+Foo', 'associatedtype'), decl('P+Dup', 'typealias', { alias: ['Int'] })], [ext('P', { selfTypes: ['Q', 'K'] })])],
    [C, record([decl('Two', 'protocol', { supers: ['One', 'Other'] }), decl('One', 'protocol'), decl('One+Tag', 'associatedtype'), decl('Other', 'protocol'), decl('extension Other+Tag', 'typealias', { alias: ['Int'] }), decl('R', 'protocol'), decl('extension R+Tag', 'typealias', { alias: ['Int'] })], [ext('Other'), ext('R'), ext('R', { selfTypes: ['Two'] })])],
  ]);
  const within = 'extension P where Q K';
  assert.deepEqual([type(l, 'Foo', USE, within), value(l, 'Foo.x', USE, within), type(l, 'Self.Only', USE, within), type(l, 'Self.Mark', USE, within)], [files(A), files(A), files(A), files(A)]);
  assert.deepEqual([type(l, 'Self.Foo', USE, within), value(l, 'Self.Foo.x', USE, within)], [ambiguous(B, USE), ambiguous(B, USE)]);
  assert.notDeepEqual(type(l, 'Tag', C, 'extension R where Two'), files(C), 'a name not told in one of them');
  assert.deepEqual([type(l, 'Bar', USE, within), type(l, 'Self.Bar', USE, within)], [files(A), ambiguous(A, B)]);
  assert.deepEqual([type(l, 'Dup', USE, within), type(l, 'Self.Dup', USE, within)], [ambiguous(B, USE), ambiguous(B, USE)]);
});

test('step 1: in an expression an associated type a class satisfies is one of the class', () => {
  const l = lookup([
    [A, record([decl('K', 'class', { supers: ['D'] }), decl('D', 'protocol'), decl('D+Foo', 'associatedtype')])],
    [USE, record([decl('E', 'protocol'), decl('extension E+Foo', 'typealias', { alias: ['Int'] })], [ext('E'), ext('E', { selfTypes: ['K'] })])],
  ]);
  assert.deepEqual([value(l, 'Foo.x', USE, 'extension E where K'), type(l, 'Foo', USE, 'extension E where K')], [files(A), files(USE)]);
});

test('step 1: what a class Self must be holds or may hold stops the search, and a name of Self is followed further', () => {
  const l = lookup([
    [A, record([decl('K', 'class', { supers: ['D'], members: ['Val'], unseen: ['Lost'] }), decl('D', 'protocol'), decl('extension D+Tag', 'typealias', { alias: ['Int'] })], [ext('D')])],
    [B, record([decl('Q', 'protocol'), decl('Q+Val', 'typealias', { alias: ['Int'] }), decl('Q+Lost', 'associatedtype'), decl('Q+Page', 'typealias', { alias: ['Row'] })])],
    [C, record([decl('Row'), decl('Row+In'), decl('extension Menu+Label')], [ext('Menu')])],
    [USE, record([decl('P', 'protocol')], [ext('P', { selfTypes: ['Q', 'K'] }), ext('Menu')])],
    ['Sources/App/x/X.swift', record([decl('E', 'protocol'), decl('extension E+Tag', 'typealias', { alias: ['Int'] })], [ext('E'), ext('E', { selfTypes: ['K'] })])],
  ]);
  const within = 'extension P where Q K';
  assert.deepEqual([value(l, 'Val.x', USE, within), type(l, 'Lost', USE, within)], ['unfollowed', 'unfollowed']);
  assert.deepEqual(value(l, 'Tag.x', USE, within), files(A), 'a protocol of the class');
  assert.deepEqual(value(l, 'Tag.x', 'Sources/App/x/X.swift', 'extension E where K'), ambiguous(A, 'Sources/App/x/X.swift'), 'the compiler keeps the one that fits');
  assert.deepEqual([type(l, 'Self.Page', USE, within), type(l, 'Self.Page.In', USE, within)], [files(B), files(C)]);
  assert.deepEqual(type(l, 'Label', USE, 'extension Menu'), files(C), 'what the repository adds to a library type under the name of a parameter');
  const only = lookup([[A, record([decl('Q', 'protocol', { members: ['Val'] })])], [USE, record([decl('P', 'protocol')], [ext('P', { selfTypes: ['Q'] })])]]);
  assert.deepEqual([value(only, 'Self.Val', USE, 'extension P where Q'), value(only, 'Self.Val.x', USE, 'extension P where Q')], [files(A), 'unfollowed']);
});

test('step 1: what Self must be is itself looked up in the extended type first', () => {
  const l = lookup([
    [A, record([decl('Q', 'protocol'), decl('Q+Foo', 'associatedtype')])],
    [B, record([decl('Q2', 'protocol'), decl('Q2+Foo', 'typealias', { alias: ['Row'] }), decl('Row'), decl('Row+In')])],
    [USE, record([decl('P', 'protocol'), decl('extension P+Q', 'typealias', { alias: ['Q2'] }), decl('extension P where Q+Out', 'typealias', { alias: ['Foo'] })], [ext('P'), ext('P', { selfTypes: ['Q'] })])],
    [C, record([decl('Foo')])],
  ]);
  assert.deepEqual(type(l, 'Foo', USE, 'extension P where Q'), files(B));
  assert.deepEqual(type(l, 'Out.In', USE, 'extension P where Q'), files(B), 'an alias declared there stands for what the name means there');
});

test('step 1: a type Self must be that is of a library, that cannot be told, or whose file is damaged', () => {
  const l = lookup([
    [A, record([decl('Foo'), decl('Body'), decl('Lost'), decl('Element')])],
    [B, record([decl('Q', 'protocol', { unseen: ['Lost'] }), decl('Q+Element', 'typealias', { alias: ['Int'] }), decl('Q+Label', 'associatedtype')])],
    [C, record([decl('extension View+Page')], [ext('View')])],
    [USE, record([decl('P', 'protocol')], [ext('P', { selfTypes: ['View'] }), ext('P', { selfTypes: ['Gen.Q'] }), ext('P', { selfTypes: ['Q'] }), ext('Sequence', { selfTypes: ['Q'] })], { imports: imports('Core') })],
    [CORE, record([decl('Gen')])],
  ]);
  assert.deepEqual(type(l, 'Foo', USE, 'extension P where View'), files(A));
  assert.deepEqual(type(l, 'Page', USE, 'extension P where View'), files(C), 'what the repository adds to it');
  assert.deepEqual(type(l, 'Self.Page', USE, 'extension P where View'), files(C));
  assert.deepEqual(type(l, 'Body', USE, 'extension P where View'), 'unfollowed', 'the library may have it');
  assert.deepEqual(type(l, 'Lost', USE, 'extension P where Q'), 'unfollowed');
  assert.deepEqual(type(l, 'Element', USE, 'extension P where Q'), files(B));
  assert.deepEqual(type(l, 'Element', USE, 'extension Sequence where Q'), 'unfollowed', 'the library has its own');
  const untold = lookup([[A, record([decl('Foo')])], [B, record([decl('Q', 'protocol')])], [USE, record([decl('P', 'protocol')], [ext('P', { selfTypes: ['Q.Gone'] })])]]);
  assert.deepEqual(type(untold, 'Foo', USE, 'extension P where Q.Gone'), 'unfollowed');
  assert.deepEqual(type(untold, 'Self.Foo', USE, 'extension P where Q.Gone'), 'unfollowed');
});

test('step 1: an enclosing type from the inside, its superclasses and every part of A & B', () => {
  const l = lookup([
    [A, record([decl('Style'), decl('Mark'), decl('Note')])],
    [B, record([decl('Base', 'class'), decl('Base+Style'), decl('P', 'protocol'), decl('P+Mark', 'associatedtype'), decl('Both', 'typealias', { alias: ['Base', 'P'] })])],
    [C, record([decl('Sub', 'class', { supers: ['Both'] }), decl('Sub+In')])],
  ]);
  assert.deepEqual(type(l, 'Style', C, 'Sub+In'), files(B));
  assert.deepEqual(type(l, 'Mark', C, 'Sub'), files(A), 'a member of an adopted protocol is taken last');
  assert.deepEqual(value(l, 'Mark', C, 'Sub'), files(B), 'and in an expression at once');
  assert.deepEqual(type(l, 'Note', C, 'Sub'), files(A));
});

test('step 1: an extension of A.B opens B and not A', () => {
  const l = lookup([[A, record([decl('Item')])], [B, record([decl('API', 'enum'), decl('API+Item'), decl('API+V2', 'enum')])], [C, record([], [ext('API.V2')])]]);
  assert.deepEqual(type(l, 'Item', C, 'extension API.V2'), files(A));
});

test('step 1: a supertype from outside does not end the search', () => {
  const l = lookup([
    [A, record([decl('Place'), decl('Element')])],
    [B, record([decl('extension Card+Place')], [ext('Card')])],
    [C, record([decl('Card'), decl('Card+Found', 'struct', { supers: ['Equatable'] }), decl('extension NSView+Frame')], [ext('NSView')])],
    [D, record([decl('Panel', 'class', { supers: ['NSView'] })])],
  ]);
  assert.deepEqual(type(l, 'Place', C, 'Card+Found'), files(B));
  assert.deepEqual(type(l, 'Frame', D, 'Panel'), files(C), 'the types the repository added to it');
  assert.deepEqual(type(l, 'Element', D), files(A));
});

test('step 1: a name a supertype from outside may declare is outside, and unfollowed where the repository has a type of it the file sees', () => {
  const l = lookup([
    [CORE, record([pub('ID'), decl('Key')])],
    [A, record([decl('Element'), decl('Value', 'struct', { access: 'private' })])],
    [B, record([decl('Row', 'struct', { supers: ['Sequence'] }), decl('Row+Body', 'struct', { supers: ['View'] }), decl('Out'), decl('Out+Index'), decl('Out+In', 'struct', { supers: ['Collection'] })], [], { imports: imports('Core') })],
    [C, record([decl('Box', 'struct', { params: ['Element'] }), decl('Box+It', 'struct', { supers: ['IteratorProtocol'] })])],
  ]);
  assert.deepEqual(type(l, 'Element', B, 'Row'), 'unfollowed');
  assert.deepEqual(value(l, 'Element', B, 'Row'), 'unfollowed');
  assert.deepEqual(type(l, 'Element.Part', B, 'Row'), 'unfollowed');
  assert.deepEqual(type(l, 'ID', B, 'Row'), files(CORE), 'a Sequence has no ID');
  assert.deepEqual(type(l, 'Index', B, 'Out+In'), 'unfollowed', 'in a type further out');
  assert.deepEqual(type(l, 'Body', B, 'Row'), files(B), 'the own member comes before');
  assert.deepEqual(type(l, 'Success', B, 'Row'), 'outside', 'no type of the name');
  assert.deepEqual(type(l, 'Value', B, 'Row'), 'outside', 'one the file does not see');
  assert.deepEqual(type(l, 'Key', B, 'Row'), 'outside', 'nor this one');
  assert.deepEqual(type(l, 'Element', C, 'Box+It'), 'outside', 'a type parameter further out');
});

test('step 1: in an extension of a type from outside, what the repository added, then the parameter names', () => {
  const l = lookup([
    [A, record([decl('Element'), decl('Row')])],
    [B, record([decl('extension Array+Page'), decl('extension Swift.Dictionary+Slot')], [ext('Array'), ext('Swift.Dictionary')])],
    [C, record([], [ext('Array'), ext('Swift.Dictionary')])],
  ]);
  assert.deepEqual(type(l, 'Page', C, 'extension Array'), files(B));
  assert.deepEqual(type(l, 'Slot', C, 'extension Swift.Dictionary'), files(B));
  assert.deepEqual(type(l, 'Element', C, 'extension Array'), 'outside');
  assert.deepEqual(type(l, 'Row', C, 'extension Array'), files(A));
});

test('step 1: in an expression a member that is no type ends the search, in the place of a type it does not', () => {
  const l = lookup([[A, record([decl('Text')])], [B, record([decl('Kind', 'enum', { members: [{ name: 'Text', kind: 'case' }] })])]]);
  assert.deepEqual(value(l, 'Text', B, 'Kind'), files(B), 'the case is the file\'s own');
  assert.deepEqual(type(l, 'Text', B, 'Kind'), files(A));
  assert.deepEqual(value(l, 'Kind.Text', A), files(B));
});

test('step 2: a type of the module; in an expression a function or a variable of the module ends the search', () => {
  const l = lookup([[CORE, record([pub('Label')])], [A, record([decl('Label', 'func')])], [USE, importing('Core')]]);
  assert.deepEqual(value(l, 'Label'), 'unfollowed', 'case 85');
  assert.deepEqual(type(l, 'Label'), files(CORE));
});

test('cases 52, 53 and 57: the own module first, a module not imported not at all, and M::T', () => {
  const l = lookup([[CORE, record([pub('Row')])], [OTHER, record([pub('Row')])], [A, record([decl('Row')])], [USE, importing('Core')], [B, importing('Core', 'Other')]]);
  assert.deepEqual(value(l, 'Row'), files(A));
  assert.deepEqual(value(l, 'Core.Row'), files(CORE));
  assert.deepEqual(type(l, 'Core::Row', B), files(CORE));
  assert.deepEqual(type(l, 'Other::Row', B), files(OTHER));
  const plain = lookup([[CORE, record([pub('Row')])], [OTHER, record([pub('Row')])], [USE, importing('Core')]]);
  assert.deepEqual(value(plain, 'Row'), files(CORE), 'case 53');
});

test('case 54: two imports of one name are ambiguous', () => {
  const l = lookup([[CORE, record([pub('Row')])], [OTHER, record([pub('Row')])], [USE, importing('Core', 'Other')]]);
  assert.deepEqual(value(l, 'Row'), ambiguous(CORE, OTHER));
});

test('step 3, case 55: an import of the name alone breaks the tie', () => {
  const l = lookup([[CORE, record([pub('Row')])], [OTHER, record([pub('Row')])], [USE, record([], [], { imports: [...imports('Core', 'Other'), scoped('Other.Row')] })]]);
  assert.deepEqual(value(l, 'Row'), files(OTHER));
  assert.deepEqual(l.resolve('Other.Row', 'swift-declaration', USE, ''), files(OTHER));
});

test('step 3, cases 56 and 72: an import of one name from outside takes the name, passed on by another file or module', () => {
  const sameModule = lookup([[CORE, record([pub('URL', 'protocol')])], [A, record([], [], { imports: [{ path: 'Foundation.URL', kind: 'struct', attributes: ['_exported'] }] })], [USE, importing('Core')]]);
  assert.deepEqual(type(sameModule, 'URL'), 'outside');
  assert.deepEqual(value(sameModule, 'URL'), 'outside');
  const through = lookup([[CORE, record([pub('URL', 'protocol')])], [KIT, record([], [], exported('Foundation.URL', 'struct'))], [USE, importing('Core', 'Kit')]]);
  assert.deepEqual(type(through, 'URL'), 'outside');
});

test('step 4, case 59: an @_exported import in one file counts for the module, and through modules to any depth', () => {
  const l = lookup([
    [CORE, record([pub('Order')])],
    [KIT, record([], [], exported('Core'))],
    [OTHER, record([], [], exported('Kit'))],
    [A, record([], [], exported('Other'))],
    [USE, record()],
  ]);
  assert.deepEqual(value(l, 'Order'), files(CORE));
});

test('steps 3 and 4: a module that declares the name hides what it passes on', () => {
  const MID = 'Sources/Net/Mid.swift';
  const l = lookup([
    [CORE, record([pub('Row'), pub('Only'), pub('Tone', 'enum', { members: [{ name: 'gold', kind: 'case', access: 'public' }] })])],
    [KIT, record([pub('Row'), pub('Tone'), decl('Only')], [], { imports: [{ path: 'Core', attributes: ['_exported'] }, { path: 'Foundation.Row', kind: 'struct', attributes: ['_exported'] }] })],
    [OTHER, record([pub('Row')], [], exported('Core.Row', 'struct'))],
    [MID, record([], [], exported('Kit'))],
    [USE, importing('Kit')],
    [A, importing('Other')],
    [B, importing('Net')],
    [C, importing('Kit', 'Core')],
  ]);
  assert.deepEqual(type(l, 'Row'), files(KIT));
  assert.deepEqual(value(l, 'Tone.gold'), files(KIT), 'the member of the hidden one is not asked');
  assert.deepEqual(type(l, 'Kit.Row'), files(KIT));
  assert.deepEqual(type(l, 'Only'), files(CORE), 'a type the file does not see hides nothing');
  assert.deepEqual(type(l, 'Row', A), files(OTHER), 'one name passed on alone too');
  assert.deepEqual(type(l, 'Row', B), files(KIT), 'further on too');
  assert.deepEqual(type(l, 'Row', C), ambiguous(CORE, KIT), 'the file imports the hidden module itself');
});

test('step 3: an import of one name leads through what the module passes on', () => {
  const l = lookup([
    [CORE, record([pub('Row'), pub('Part', 'func')])],
    [KIT, record([], [], { imports: [{ path: 'Core', attributes: ['_exported'] }, { path: 'Foundation', attributes: ['_exported'] }] })],
    [OTHER, record([pub('Row'), pub('URL'), pub('Part')])],
    [NET, record([], [], exported('Core.Row', 'struct'))],
    [USE, record([], [], { imports: [scoped('Kit.Row'), scoped('Kit.URL'), scoped('Kit.Part', 'func'), ...imports('Other')] })],
    [B, importing('Net')],
  ]);
  assert.deepEqual(type(l, 'Row'), files(CORE));
  assert.deepEqual(type(l, 'URL'), 'outside', 'nobody in the repository declares it there');
  assert.deepEqual(type(l, 'Part'), files(OTHER), 'a function is no type');
  assert.deepEqual(value(l, 'Part'), 'unfollowed');
  assert.deepEqual(type(l, 'Net.Row', B), files(CORE), 'one name passed on, written with the module');
  assert.deepEqual(l.resolve('Kit.Row', 'swift-declaration', USE, ''), files(CORE));
});

test('step 4, case 61: a type that cannot be seen hides nothing', () => {
  const l = lookup([[CORE, record([decl('URL'), pub('Seen')])], [USE, importing('Core', 'Foundation')]]);
  assert.deepEqual(type(l, 'URL'), 'outside');
  assert.deepEqual(type(l, 'Seen'), files(CORE));
});

test('case 71: an import of one name does not open the module', () => {
  const l = lookup([[CORE, record([pub('Order')])], ['Sources/Core/b/URL.swift', record([pub('URL')])], [USE, record([], [], { imports: [...imports('Foundation'), scoped('Core.Order')] })]]);
  assert.deepEqual(type(l, 'Order'), files(CORE));
  assert.deepEqual(type(l, 'URL'), 'outside');
});

test('Tone: in the place of a type ambiguous, bare in an expression too, and by the member it has when one follows', () => {
  const l = lookup([
    [CORE, record([pub('Tone', 'enum', { members: [{ name: 'gold', kind: 'case', access: 'public' }] })])],
    [OTHER, record([pub('Tone', 'struct', { members: [{ name: 'bell', access: 'public' }] })])],
    [USE, importing('Core', 'Other')],
  ]);
  assert.deepEqual(type(l, 'Tone'), ambiguous(CORE, OTHER));
  assert.deepEqual(value(l, 'Tone'), ambiguous(CORE, OTHER));
  assert.deepEqual(value(l, 'Tone.gold'), files(CORE));
  assert.deepEqual(value(l, 'Tone.bell'), files(OTHER));
  assert.deepEqual(value(l, 'Tone.other'), ambiguous(CORE, OTHER));
  assert.deepEqual(type(l, 'Tone.gold'), ambiguous(CORE, OTHER));
});

test('step 5: in the place of a type the protocols of the enclosing types come after the imports', () => {
  const l = lookup([
    [CORE, record([pub('Theme')])],
    [A, record([decl('Shape', 'protocol'), decl('extension Shape+Theme', 'typealias', { alias: ['Int'] }), decl('extension Shape+Mark', 'typealias', { alias: ['Int'] })], [ext('Shape')])],
    [B, record([decl('Square', 'struct', { supers: ['Shape'] })], [], { imports: imports('Core') })],
  ]);
  assert.deepEqual(type(l, 'Theme', B, 'Square'), files(CORE));
  assert.deepEqual(type(l, 'Mark', B, 'Square'), files(A));
  assert.deepEqual(value(l, 'Theme', B, 'Square'), files(A));
  assert.deepEqual(type(l, 'Theme', B, ''), files(CORE));
});

test('step 6, case 58: a module when a further name follows, and a type of its name hides it', () => {
  const l = lookup([[NET, record([pub('Client'), pub('Only')])], [USE, importing('Net')], [B, record()]]);
  assert.deepEqual(type(l, 'Net.Client'), files(NET));
  assert.deepEqual(type(l, 'Net'), 'outside');
  assert.deepEqual(type(l, 'Net.Client', B), 'outside', 'B does not import Net');
  assert.deepEqual(type(l, 'Net.Missing'), 'outside');
  const hidden = lookup([[NET, record([pub('Client')])], [A, record([decl('Net', 'enum'), decl('Net+Client')])], [USE, importing('Net')]]);
  assert.deepEqual(type(hidden, 'Net.Client'), files(A));
});

test('further names: the file that declares each, an alias read in what it stands for, and a member nobody declares is the own type', () => {
  const l = lookup([
    [A, record([decl('Order')])],
    [B, record([decl('extension Order+Line')], [ext('Order', { members: ['empty', { name: 'make', kind: 'func' }] })])],
    [C, record([decl('Ticket', 'typealias', { alias: ['Order'] })])],
    [USE, record()],
  ]);
  assert.deepEqual(type(l, 'Order.Line'), files(B));
  assert.deepEqual(value(l, 'Order.empty'), files(B));
  assert.deepEqual(value(l, 'Order.make'), files(B));
  assert.deepEqual(value(l, 'Order.self'), files(A));
  assert.deepEqual(value(l, 'Order.empty.total'), 'unfollowed', 'a member through a value');
  assert.deepEqual(value(l, 'Ticket'), files(C));
  assert.deepEqual(value(l, 'Ticket.empty'), files(B));
  assert.deepEqual(type(l, 'Ticket.Line'), files(B));
});

test('a member or a nested type the repository adds to a type from outside, and no function', () => {
  const l = lookup([
    [A, record([decl('extension Date+Span')], [ext('Date', { members: ['start', { name: 'random', kind: 'func' }] }), ext('Color', { members: ['ink'] })])],
    [USE, importing('Foundation')],
  ]);
  assert.deepEqual(value(l, 'Date'), 'outside');
  assert.deepEqual(value(l, 'Date.start'), files(A));
  assert.deepEqual(value(l, 'Color.ink'), files(A));
  assert.deepEqual(value(l, 'Foundation.Date.start'), files(A));
  assert.deepEqual(value(l, 'Date.distantPast'), 'outside');
  assert.deepEqual(value(l, 'Date.random'), 'outside');
  assert.deepEqual(type(l, 'Date.Span'), files(A));
});

test('a function an extension adds to a library supertype is not followed through a type of the repository', () => {
  const l = lookup([[A, record([], [ext('NSObject', { members: [{ name: 'open', kind: 'func' }, 'shared'] })])], [B, record([decl('Panel', 'class', { supers: ['NSObject'] })])], [USE, record()]]);
  assert.deepEqual(value(l, 'Panel.open'), 'unfollowed');
  assert.deepEqual(value(l, 'Panel.shared'), files(A));
});

test('Self.x in a type, an extension, a type in a type, an extension of a protocol and of a type of a library', () => {
  const l = lookup([
    [A, record([decl('Box'), decl('Box+Inner'), decl('Shape', 'protocol')])],
    [B, record([decl('extension Box+Row'), decl('extension Box.Inner+Cell')], [ext('Box', { members: ['empty'] }), ext('Box.Inner', { members: ['one'] }), ext('Shape', { members: ['flat'] }), ext('Int', { members: ['zero'] })])],
    [C, record([], [ext('Box'), ext('Shape'), ext('Int')])],
  ]);
  assert.deepEqual(value(l, 'Self.empty', A, 'Box'), files(B));
  assert.deepEqual(type(l, 'Self.Row', C, 'extension Box'), files(B));
  assert.deepEqual(value(l, 'Self.one', A, 'Box+Inner'), files(B));
  assert.deepEqual(type(l, 'Self.Cell', A, 'Box+Inner'), files(B));
  assert.deepEqual(value(l, 'Self.empty', A, 'Box+Inner'), files(A), 'the type around, not the one outside it');
  assert.deepEqual(value(l, 'Self.flat', C, 'extension Shape'), files(B));
  assert.deepEqual(value(l, 'Self.zero', C, 'extension Int'), files(B));
  assert.deepEqual(value(l, 'Self.max', C, 'extension Int'), 'outside');
  assert.deepEqual(value(l, 'Self', A, 'Box'), 'outside');
  assert.deepEqual(value(l, 'Self.empty', A, ''), 'outside');
});

test('after extension and in the path of the environment', () => {
  const l = lookup([
    [A, record([decl('Order')])],
    [B, record([], [ext('EnvironmentValues', { members: [{ name: 'act', static: false }] }), ext('SwiftUI.EnvironmentValues', { members: [{ name: 'tone', static: false }] })], { imports: imports('SwiftUI') })],
    [USE, importing('SwiftUI')],
  ]);
  assert.deepEqual(l.resolve('Order', 'swift-extended', USE, ''), files(A));
  assert.deepEqual(l.resolve('Array', 'swift-extended', USE, ''), 'outside');
  assert.deepEqual(l.resolve('act', 'swift-environment', USE, ''), files(B));
  assert.deepEqual(l.resolve('tone', 'swift-environment', USE, ''), files(B));
  assert.deepEqual(l.resolve('locale', 'swift-environment', USE, ''), 'outside');
});

test('an attribute is a type, else a macro; a macro is looked up apart from types', () => {
  const l = lookup([
    [CORE, record([pub('Kept'), pub('stringify', 'macro'), pub('Both', 'macro')])],
    [A, record([decl('AddInit', 'macro'), decl('Both'), decl('stringify')])],
    [USE, importing('Core')],
  ]);
  const attribute = (name) => l.resolve(name, 'swift-attribute', USE, '');
  assert.deepEqual(attribute('Kept'), files(CORE));
  assert.deepEqual(attribute('Core.Kept'), files(CORE));
  assert.deepEqual(attribute('AddInit'), files(A));
  assert.deepEqual(attribute('Both'), files(A));
  assert.deepEqual(attribute('MainActor'), 'outside');
  assert.deepEqual(l.resolve('stringify', 'swift-macro', USE, ''), files(CORE));
  assert.deepEqual(l.resolve('Preview', 'swift-macro', USE, ''), 'outside');
});

test('import: a module of the repository, two of one name, one from outside', () => {
  const l = lookup([[CORE, record([pub('Row')])], ['Sources/Core/b/More.swift', record()], [USE, importing('Core', 'Foundation')]]);
  assert.deepEqual(l.resolve('Core', 'swift-module', USE, ''), files(CORE, 'Sources/Core/b/More.swift'));
  assert.deepEqual(l.resolve('Foundation', 'swift-module', USE, ''), 'outside');
  const two = lookup([['a/Sources/Core/A.swift', record([pub('Row')])], ['b/Sources/Core/B.swift', record([pub('Row')])], ['use/x.swift', importing('Core')]], {
    manifests: { 'a/Package.swift': manifest(['Core']), 'b/Package.swift': manifest(['Core']) },
  });
  assert.deepEqual(two.resolve('Core', 'swift-module', 'use/x.swift', ''), ambiguous('a/Sources/Core/A.swift', 'b/Sources/Core/B.swift'));
  assert.deepEqual(value(two, 'Row', 'use/x.swift'), ambiguous('a/Sources/Core/A.swift', 'b/Sources/Core/B.swift'));
});

test('a declaration form reads the module whether or not the file imports it, as #externalMacro needs', () => {
  const l = lookup([[CORE, record([decl('AddInitMacro'), decl('helper', 'func')])], [USE, record()]]);
  assert.deepEqual(l.resolve('Core.AddInitMacro', 'swift-declaration', USE, ''), files(CORE));
  assert.deepEqual(l.resolve('Core::helper', 'swift-declaration', USE, ''), files(CORE));
  assert.deepEqual(l.resolve('Core.Missing', 'swift-declaration', USE, ''), 'outside');
  assert.deepEqual(l.resolve('Foundation.URL', 'swift-declaration', USE, ''), 'outside');
});

test('@testable shows what has no public, package stays in its package', () => {
  const l = lookup([
    [CORE, record([decl('Order'), decl('Shared', 'struct', { access: 'package' })])],
    [USE, record([], [], { imports: [{ path: 'Core', attributes: ['testable'] }] })],
    [B, importing('Core')],
  ]);
  assert.deepEqual(type(l, 'Order'), files(CORE));
  assert.deepEqual(type(l, 'Order', B), 'outside');
  assert.deepEqual(type(l, 'Shared', B), files(CORE));
});

const NO_A = 'App/a/A.swift';
const NO_B = 'App/b/B.swift';
const NO_USE = 'App/c/Use.swift';

test('a file in no target: its imports are followed, and an @_exported one counts for all such files', () => {
  const l = lookup([[CORE, record([pub('Order')])], [KIT, record([pub('Far')])], [NO_A, record([], [], exported('Kit'))], [NO_USE, importing('Core')]]);
  assert.deepEqual(type(l, 'Order', NO_USE), files(CORE));
  assert.deepEqual(type(l, 'Far', NO_USE), files(KIT));
  assert.deepEqual(l.resolve('Core', 'swift-module', NO_USE, ''), files(CORE));
});

test('a name in a file of no target that another one declares is unfollowed, its own is its own', () => {
  const l = lookup([[CORE, record([pub('Order')])], [NO_A, record([decl('Order'), decl('Mine'), decl('go', 'func')])], [NO_USE, importing('Core')]]);
  assert.deepEqual(type(l, 'Order', NO_USE), 'unfollowed');
  assert.deepEqual(type(l, 'Order', NO_A), files(NO_A));
  assert.deepEqual(type(l, 'Mine', NO_USE), 'unfollowed');
  assert.deepEqual(value(l, 'go.x', NO_USE), 'unfollowed');
  assert.deepEqual(type(l, 'String', NO_USE), 'outside');
});

test('an unknown target whose name the file imports leaves what is not found unfollowed', () => {
  const computed = `${manifest(['App'])}package.targets.append(.target(name: "Gen", path: root + "/Gen"))\n`;
  const l = lookup([[A, record([decl('Mine')])], [USE, importing('Gen')], [B, record()]], { manifests: { 'Package.swift': computed } });
  assert.deepEqual(type(l, 'Thing'), 'unfollowed');
  assert.deepEqual(type(l, 'Mine'), files(A));
  assert.deepEqual(type(l, 'Thing', B), 'outside');
  assert.deepEqual(l.resolve('Gen', 'swift-module', USE, ''), 'unfollowed');
});

test('a module with no file in the repository may declare anything', () => {
  const l = lookup([[USE, importing('Core')]], { manifests: { 'Package.swift': manifest(['App', 'Core']) } });
  assert.deepEqual(type(l, 'Thing'), 'unfollowed');
  assert.deepEqual(l.resolve('Core', 'swift-module', USE, ''), 'unfollowed');
});

test('a damaged file: what may stand at its top stops the search, what stands before the error does not', () => {
  const broken = record([decl('Early')], [], { damaged: true, unseen: ['Order', 'Request'] });
  const l = lookup([[CORE, record([pub('Order')])], [A, broken], [USE, importing('Core')]]);
  assert.deepEqual(type(l, 'Order'), 'unfollowed');
  assert.deepEqual(type(l, 'Request'), 'unfollowed');
  assert.deepEqual(type(l, 'Early'), files(A));
  assert.deepEqual(type(l, 'Core.Order'), files(CORE), 'written with its module');
  const imported = lookup([[CORE, record([], [], { damaged: true, unseen: ['Lost'] })], [USE, importing('Core')]]);
  assert.deepEqual(type(imported, 'Lost'), 'unfollowed');
  assert.deepEqual(type(imported, 'Other'), 'outside');
});

test('a damaged body may hold the name, and a record that cannot be read anything', () => {
  const l = lookup([[A, record([decl('Lost'), decl('Box', 'struct', { unseen: ['Lost'] })])], [USE, record()]]);
  assert.deepEqual(type(l, 'Lost', A, 'Box'), 'unfollowed');
  assert.deepEqual(value(l, 'Box.Lost'), 'unfollowed');
  assert.deepEqual(type(l, 'Lost'), files(A));
  const unread = lookup([[CORE, undefined], [A, record([decl('Mine')])], [USE, importing('Core')]]);
  assert.deepEqual(type(unread, 'Thing'), 'unfollowed');
  assert.deepEqual(type(unread, 'Mine'), files(A));
  assert.deepEqual(type(lookup([[B, undefined], [USE, record()]]), 'String'), 'unfollowed');
});

test('a further name a damaged file may declare is not taken for the type\'s own', () => {
  const l = lookup([[CORE, record([pub('Box')], [], {})], [A, record([decl('Mine')])], [B, record([], [], { damaged: true, unseen: ['Lost'] })], [USE, importing('Core')]]);
  assert.deepEqual([type(l, 'Mine.Lost'), type(l, 'Core.Box.Lost')], ['unfollowed', 'unfollowed']);
  assert.deepEqual([type(l, 'Mine.Own'), type(l, 'Core.Box.Own')], [files(A), files(CORE)]);
  const extended = lookup([[A, record([decl('Mine', 'struct', { supers: ['Sendable'] })])], [B, record([], [], { damaged: true, unseen: ['Lost'] })], [USE, record([], [ext('Mine.Lost', { members: ['x'] })])]]);
  assert.deepEqual(value(extended, 'Self.x', USE, 'extension Mine.Lost'), 'unfollowed', 'the extended type is not one of a library');
  const there = lookup([[CORE, record([pub('Box')], [], { damaged: true, unseen: ['Lost'] })], [USE, importing('Core')]]);
  assert.deepEqual([type(there, 'Box.Lost'), type(there, 'Box.Own')], ['unfollowed', files(CORE)]);
});

test('inside a type its damaged file does not record, a name is not looked up further out', () => {
  const l = lookup([[A, record([decl('Kind')])], [B, record([], [], { damaged: true, unseen: ['Card'] })]]);
  assert.deepEqual(type(l, 'Kind', B, 'Card'), 'unfollowed');
  assert.deepEqual(type(l, 'Kind', B), files(A));
});

test('two files of one owner and of two: all files are answered, owners are not asked', () => {
  const l = lookup([[A, record([decl('Kind')])], [B, record([decl('Kind')])], [USE, record()]]);
  assert.deepEqual(type(l, 'Kind'), files(A, B));
});

test('names written with backticks that hold a dot or a colon', () => {
  const l = lookup([[A, record([decl('a\\.b')])], [USE, record()]]);
  assert.deepEqual(type(l, 'a\\.b'), files(A));
});

test('step 1: two parts of A & B with one name are ambiguous, and an extended type that cannot be told ends the search', () => {
  const l = lookup([
    [CORE, record([pub('Kind')])],
    [OTHER, record([pub('Kind')])],
    [A, record([decl('P', 'protocol'), decl('P+Item', 'associatedtype'), decl('Both', 'typealias', { alias: ['P', 'Q'] }), decl('Row')])],
    [B, record([decl('Q', 'protocol'), decl('Q+Item', 'associatedtype'), decl('Card', 'struct', { supers: ['Both'] })])],
    [C, record([decl('Both2', 'typealias', { alias: ['P', 'Q'] })], [ext('Kind', { members: ['one'] }), ext('Both2', { members: ['size'] })], { imports: imports('Core', 'Other') })],
  ]);
  assert.deepEqual(value(l, 'Item', B, 'Card'), ambiguous(A, B));
  assert.deepEqual(value(l, 'Item', C, 'extension Both2'), ambiguous(A, B));
  assert.deepEqual(value(l, 'Card.Item.x', B), ambiguous(A, B));
  assert.deepEqual(type(l, 'Row', C, 'extension Kind'), 'unfollowed');
  assert.deepEqual(value(l, 'Self.one', C, 'extension Kind'), 'unfollowed');
  assert.deepEqual(value(l, 'Self.size', C, 'extension Both2'), files(C));
  assert.deepEqual(value(l, 'Self.Item', C, 'extension Both2'), files(A, B));
});

test('step 1: a value the repository adds to a type from outside hides nothing in the place of a type', () => {
  const l = lookup([[A, record([decl('Row')])], [B, record([], [ext('Color', { members: ['Row'] })])]]);
  assert.deepEqual(type(l, 'Row', B, 'extension Color'), files(A));
  assert.deepEqual(value(l, 'Row', B, 'extension Color'), files(B));
});

test('step 5 asks the types around one after the other', () => {
  const l = lookup([[A, record([decl('P', 'protocol'), decl('extension P+Mark', 'typealias', { alias: ['Int'] })], [ext('P')])], [B, record([decl('Out', 'struct', { supers: ['P'] }), decl('Out+In')])]]);
  assert.deepEqual(type(l, 'Mark', B, 'Out+In'), files(A));
});

test('step 4: of two imports a member picks also by a nested type, and a function of the name beside a type is not told', () => {
  const l = lookup([
    [CORE, record([pub('Tone'), pub('Tone+Part'), pub('Mix')])],
    [OTHER, record([pub('Tone'), pub('Mix', 'func')])],
    [USE, importing('Core', 'Other')],
  ]);
  assert.deepEqual(value(l, 'Tone.Part'), files(CORE));
  assert.deepEqual(value(l, 'Mix'), 'unfollowed');
  assert.deepEqual(type(l, 'Mix'), files(CORE));
});

test('step 3: what an import of the name alone finds is not touched by what other imports open', () => {
  const l = lookup([
    [CORE, record([pub('Row')])],
    [OTHER, record([pub('Row', 'func')], [], { damaged: true, unseen: ['Row'] })],
    [KIT, record([], [], { damaged: true, unseen: ['Row'], ...exported('Core.Row', 'struct') })],
    [USE, record([], [], { imports: [scoped('Core.Row'), ...imports('Other')] })],
    [A, importing('Kit')],
    [B, record([], [], { imports: [scoped('Foundation.Row'), scoped('Core.Row')] })],
    [C, record([], [], { imports: [scoped('Kit.Row')] })],
    [D, record([], [], { imports: [scoped('Kit.Row'), scoped('Core.Row')] })],
  ]);
  assert.deepEqual(type(l, 'Row'), files(CORE));
  assert.deepEqual(value(l, 'Row'), files(CORE));
  assert.deepEqual(type(l, 'Row', A), 'unfollowed', 'Kit may declare one of its own');
  assert.deepEqual(type(l, 'Kit.Row', A), 'unfollowed');
  assert.deepEqual(type(l, 'Row', B), 'unfollowed', 'from outside and from the repository');
  assert.deepEqual(type(l, 'Row', C), 'unfollowed');
  assert.deepEqual(type(l, 'Row', D), 'unfollowed');
});

test('an import of a path without a kind opens the module, and one of a name in a module without files is unfollowed', () => {
  const l = lookup([
    [CORE, record([pub('Row')])],
    [OTHER, record([pub('Gone')])],
    [USE, importing('Core.Part')],
    [A, record([], [], { imports: [scoped('Net.Gone'), ...imports('Other')] })],
  ]);
  assert.deepEqual(type(l, 'Row'), files(CORE));
  assert.deepEqual(type(l, 'Gone', A), 'unfollowed');
});

test('@testable of the file stays when the module is passed on too, and counts in no other file', () => {
  const testable = (path, ...more) => ({ path, attributes: ['testable', ...more] });
  const l = lookup([
    [CORE, record([decl('Low'), pub('High')])],
    [KIT, record([], [], exported('Core'))],
    [USE, record([], [], { imports: [testable('Core'), ...imports('Kit')] })],
    [A, record([], [], { imports: [testable('Core', '_exported')] })],
    [B, record()],
  ]);
  assert.deepEqual(type(l, 'Low'), files(CORE));
  assert.deepEqual(type(l, 'Low', A), files(CORE));
  assert.deepEqual(type(l, 'High', B), files(CORE));
  assert.deepEqual(type(l, 'Low', B), 'outside');
});

test('a member another module adds is seen once a file of the module imports it, and in a file of no target only by its own import', () => {
  const l = lookup([
    [CORE, record([pub('Theme')])],
    [KIT, record([], [ext('Theme', { members: [{ name: 'dark', access: 'public' }] })], { imports: imports('Core') })],
    [OTHER, importing('Core')],
    [USE, importing('Core')],
    [A, importing('Kit')],
    ['App/a/A.swift', importing('Kit')],
    ['App/b/B.swift', importing('Core')],
  ]);
  assert.deepEqual(value(l, 'Theme.dark'), files(KIT));
  assert.deepEqual(value(l, 'Theme.dark', OTHER), files(CORE), 'no file of Other imports Kit');
  assert.deepEqual(value(l, 'Theme.dark', 'App/b/B.swift'), files(CORE));
});

test('two modules of one name: a name only one of them has is not told, unless it is imported alone', () => {
  const [ONE, TWO, X, Y] = ['a/Sources/Core/A.swift', 'b/Sources/Core/B.swift', 'use/x.swift', 'use/y.swift'];
  const l = lookup([[ONE, record([pub('Row'), pub('Row+In'), pub('make', 'func')])], [TWO, record([pub('Mix', 'macro')])], [X, importing('Core')], [Y, record([], [], { imports: [scoped('Core.Row')] })]], {
    manifests: { 'a/Package.swift': manifest(['Core']), 'b/Package.swift': manifest(['Core']) },
  });
  assert.deepEqual(type(l, 'Row', X), ambiguous(ONE));
  assert.deepEqual(type(l, 'Row', Y), files(ONE));
  assert.deepEqual(type(l, 'Core.Row.In', X), ambiguous(ONE));
  assert.deepEqual(type(l, 'Core::Row', X), ambiguous(ONE));
  assert.deepEqual(l.resolve('Core.make', 'swift-declaration', X, ''), ambiguous(ONE));
  assert.deepEqual(type(l, 'Core.Gone', X), 'unfollowed');
  assert.deepEqual(l.resolve('Core.Mix', 'swift-macro', X, ''), files(TWO));
});

test('a dotted name for a supertype or an extended type is never the type before its last name', () => {
  const l = lookup([
    [A, record([decl('Order'), decl('Order+Row'), decl('Panel', 'class', { supers: ['NSView'] })])],
    [B, record([decl('Row')], [ext('Order.Gone')])],
    [C, record([decl('Card', 'class', { supers: ['Order.Gone'] })])],
    [D, record([], [ext('Panel.Style', { members: ['flat'] })])],
    [USE, record()],
  ]);
  assert.deepEqual(type(l, 'Order.Gone'), files(A), 'a use leads to what is known');
  assert.deepEqual(type(l, 'Order.Gone.Row'), 'unfollowed');
  assert.deepEqual(type(l, 'Panel.Style.Row'), 'outside');
  assert.deepEqual(type(l, 'Row', B, 'extension Order.Gone'), 'unfollowed');
  assert.deepEqual(type(l, 'Row', C, 'Card'), 'unfollowed');
  assert.deepEqual(type(l, 'Row', D, 'extension Panel.Style'), files(B));
});

test('what the repository adds to a type from outside is found when the type is imported by its name, or passed on', () => {
  const l = lookup([
    [CORE, record([], [], exported('Foundation.Date', 'struct'))],
    [KIT, record([], [], exported('Foundation'))],
    [A, record([decl('extension Date+Span')], [ext('Date', { members: ['start'] })], { imports: [scoped('Foundation.Date')] })],
    [USE, importing('Core', 'Kit')],
  ]);
  assert.deepEqual(value(l, 'Date.start', A), files(A));
  assert.deepEqual(type(l, 'Date.Span', A), files(A));
  assert.deepEqual(value(l, 'Date.start'), files(A));
  assert.deepEqual(value(l, 'Core.Date.start'), files(A));
  assert.deepEqual(value(l, 'Kit.Date.start'), files(A));
  assert.deepEqual(value(l, 'Date.now', A), 'outside');
  assert.deepEqual(value(l, 'Date', A), 'outside');
});

test('what the repository adds to a type from outside along a dotted name', () => {
  const l = lookup([
    [A, record([decl('extension Date+Span')], [ext('Date', { members: ['start'], unseen: ['Lost'] }), ext('Date.Span', { members: ['week'] })])],
    [CORE, record([pub('extension URL+Part')], [ext('URL')])],
    [OTHER, record([pub('extension URL+Part')], [ext('URL')])],
    [USE, importing('Core', 'Other')],
  ]);
  assert.deepEqual(value(l, 'Date.Span.week'), files(A));
  assert.deepEqual(value(l, 'Date.start.x'), 'unfollowed', 'a member through a value');
  assert.deepEqual(type(l, 'Date.start'), 'outside', 'a value is no type');
  assert.deepEqual(value(l, 'Date.Lost'), 'unfollowed');
  assert.deepEqual(type(l, 'URL.Part'), ambiguous(CORE, OTHER));
});

test('the own module by its name, a module nobody imports and a target that is not known', () => {
  const computed = `${manifest(['App', 'Core'])}package.targets.append(.target(name: "Gen", path: root + "/Gen"))\n`;
  const l = lookup([[CORE, record([pub('Row')])], [A, record([decl('Row')])], [USE, importing('Gen')], [B, record([decl('Out'), decl('Out+Row')])]], { manifests: { 'Package.swift': computed } });
  assert.deepEqual(type(l, 'App.Row', B, 'Out'), files(A));
  assert.deepEqual(value(l, 'Core.Row', B), 'outside');
  assert.deepEqual(type(l, 'Gen.Row'), 'unfollowed');
  assert.deepEqual(type(l, 'Gen::Row'), 'unfollowed');
  assert.deepEqual(l.resolve('Gen.Row', 'swift-declaration', USE, ''), 'unfollowed');
  assert.deepEqual(l.resolve('Gen.Row', 'swift-macro', USE, ''), 'unfollowed');
  assert.deepEqual(l.resolve('Row', 'swift-macro', USE, ''), 'unfollowed');
  assert.deepEqual(l.resolve('Row', 'swift-declaration', USE, ''), 'unfollowed', 'no module is written');
  assert.deepEqual(l.resolve('Row', 'swift-other', USE, ''), 'unfollowed', 'no form anybody knows');
});

test('a declaration form is read as its module sees it, and an empty module may hold it', () => {
  const l = lookup([
    [CORE, record([decl('helper', 'func'), decl('Impl'), decl('Impl+In')])],
    [KIT, record([], [], exported('Core'))],
    [USE, record()],
  ]);
  const declaration = (written) => l.resolve(written, 'swift-declaration', USE, '');
  assert.deepEqual(declaration('Core.helper'), files(CORE));
  assert.deepEqual(declaration('Core.helper.x'), 'unfollowed');
  assert.deepEqual(declaration('Core.Impl.In'), files(CORE));
  assert.deepEqual(declaration('Net.Impl'), 'unfollowed');
  const l2 = lookup([[CORE, record([pub('Row'), pub('go', 'func')])], [USE, importing('Core')]]);
  assert.deepEqual(value(l2, 'Core.go'), 'unfollowed', 'a function gives no edge');
  assert.deepEqual(type(l2, 'Core.go'), 'outside', 'and is no type');
});

test('macros: the own module first, by the module, two of one name, a damaged file, a file in no target', () => {
  const l = lookup([
    [CORE, record([pub('Mix', 'macro'), pub('Low', 'macro'), pub('Two', 'macro')])],
    [OTHER, record([pub('Two', 'macro'), decl('Hid', 'macro')], [], { damaged: true, unseen: ['Lost'] })],
    [A, record([decl('Low', 'macro')])],
    [USE, importing('Core', 'Other')],
    [B, record([], [], { imports: [scoped('Core.Row')] })],
    [KIT, record([pub('Low', 'macro')])],
    ['App/a/A.swift', record([decl('Far', 'macro')])],
    ['App/b/B.swift', importing('Core')],
  ]);
  const macro = (written, file = USE) => l.resolve(written, 'swift-macro', file, '');
  assert.deepEqual(macro('Low'), files(A));
  assert.deepEqual(macro('Core.Low'), files(CORE));
  assert.deepEqual(macro('Core::Low'), files(CORE));
  assert.deepEqual(macro('App.Low'), files(A));
  assert.deepEqual(macro('Kit.Low'), 'outside', 'not imported');
  assert.deepEqual(macro('Foundation.Low'), 'outside');
  assert.deepEqual(macro('Two'), ambiguous(CORE, OTHER));
  assert.deepEqual(macro('Hid'), 'outside');
  assert.deepEqual(macro('Lost'), 'unfollowed');
  assert.deepEqual(macro('Mix', B), 'outside', 'an import of one name opens no macro');
  assert.deepEqual(macro('Far', 'App/a/A.swift'), files('App/a/A.swift'));
  assert.deepEqual(macro('Far', 'App/b/B.swift'), 'unfollowed');
  assert.deepEqual(macro('Mix', 'App/b/B.swift'), files(CORE));
});

test('files in no target that declare one name: each its own', () => {
  const l = lookup([['App/a/A.swift', record([decl('Row')])], ['App/b/B.swift', record([decl('Row')])], [A, record([decl('Kind')])], [B, record([decl('Kind')])]]);
  assert.deepEqual(type(l, 'Row', 'App/a/A.swift'), files('App/a/A.swift'));
  assert.deepEqual(type(l, 'Row', 'App/b/B.swift'), files('App/b/B.swift'));
  assert.deepEqual(type(l, 'Kind', A), files(A, B), 'in a module both are its');
});

test('an attribute the lookup of types stops at is no macro, and a damaged extension of the environment', () => {
  const l = lookup([[CORE, record([pub('Kept')])], [OTHER, record([pub('Kept')])], [A, record([decl('Kept', 'macro')], [ext('EnvironmentValues', { unseen: ['act'] })])], [USE, importing('Core', 'Other')]]);
  assert.deepEqual(l.resolve('Kept', 'swift-attribute', USE, ''), ambiguous(CORE, OTHER));
  assert.deepEqual(l.resolve('act', 'swift-environment', USE, ''), 'unfollowed');
});

test('a module without a Swift file that is there may declare anything', () => {
  const l = lookup([[USE, importing('Core')], [A, record()]], { extra: ['Sources/Core/notes.txt'] });
  assert.deepEqual(type(l, 'Thing'), 'unfollowed');
  assert.deepEqual(type(l, 'Core.Thing'), 'unfollowed');
  assert.deepEqual(type(l, 'Core::Thing'), 'unfollowed');
  assert.deepEqual(type(l, 'Thing', A), 'outside');
  assert.deepEqual(l.resolve('Core', 'swift-module', USE, ''), 'unfollowed');
});

test('modules that pass each other on end the search', () => {
  const l = lookup([[CORE, record([pub('Row')], [], exported('Kit'))], [KIT, record([], [], exported('Core'))], [USE, importing('Kit')]]);
  assert.deepEqual(type(l, 'Row'), files(CORE));
  assert.deepEqual(type(l, 'Gone'), 'outside');
  assert.deepEqual(l.resolve('Gone', 'swift-macro', USE, ''), 'outside');
});

test('a module imported whole and by one name opens as a whole, one name alone opens no macro and names no other target', () => {
  const computed = `${manifest(['App', 'Core', 'Kit', 'Other'])}package.targets.append(.target(name: "Gen", path: root + "/Gen"))\n`;
  const l = lookup([
    [CORE, record([pub('Row'), pub('Mix', 'macro')])],
    [KIT, record([], [], exported('Core'))],
    [USE, record([], [], { imports: [scoped('Core.Row'), ...imports('Core', 'Foundation')] })],
    [A, record([], [], { imports: [scoped('Kit.Row'), scoped('Gen.Part')] })],
    [B, record([], [], { imports: [scoped('Foundation.Row'), scoped('Kit.Row', 'func')] })],
    ['Sources/Core/go.swift', record([pub('Part', 'func')])],
    [C, record([], [], { imports: [scoped('Foundation.Part'), scoped('Core.Part', 'func'), ...imports('Other')] })],
    [OTHER, record([pub('Part')], [], exported('Core.Row', 'struct'))],
    [D, importing('Other')],
  ], { manifests: { 'Package.swift': computed } });
  const macro = (name, file) => l.resolve(name, 'swift-macro', file, '');
  assert.deepEqual(macro('Mix', USE), files(CORE));
  assert.deepEqual(macro('Gone', USE), 'outside');
  assert.deepEqual(macro('Mix', A), 'outside');
  assert.deepEqual(macro('Mix', D), 'outside', 'nor does one name passed on');
  assert.deepEqual(type(l, 'Part', A), 'unfollowed');
  assert.deepEqual(type(l, 'Other', A), 'outside');
  assert.deepEqual(type(l, 'Part', C), 'outside', 'the function is no type');
  assert.deepEqual(type(l, 'Gen.Row', USE), 'unfollowed');
});

test('several modules of one name pass on what they pass on as doubtfully, and a sure way to one of them counts', () => {
  const [ONE, FAR, MID, TWO, X, Y] = ['a/Sources/Core/A.swift', 'a/Sources/Far/F.swift', 'a/Sources/Mid/M.swift', 'b/Sources/Core/B.swift', 'use/x.swift', 'use2/y.swift'];
  const make = (order) => lookup([[ONE, record([pub('Row')], [], exported('Far'))], [FAR, record([pub('Away')])], [MID, record([], [], exported('Core'))], [TWO, record()], [X, importing('Core')], [Y, importing(...order)]], {
    manifests: { 'a/Package.swift': manifest(['Core', 'Far', 'Mid']), 'b/Package.swift': manifest(['Core']) },
  });
  for (const order of [['Core', 'Mid'], ['Mid', 'Core']]) {
    const l = make(order);
    assert.deepEqual(type(l, 'Away', X), ambiguous(FAR));
    assert.deepEqual(type(l, 'Row', Y), files(ONE));
  }
});

test('a name written with its module: access holds, further names are read on, a module nobody imports says nothing', () => {
  const l = lookup([
    [CORE, record([pub('Order'), decl('Low')])],
    ['Sources/Core/b/Line.swift', record([pub('extension Order+Line')], [ext('Order')])],
    [KIT, record([], [], { damaged: true, unseen: ['Lost'] })],
    [USE, importing('Core')],
    [A, record([decl('extension Date+Span')], [ext('Date', { members: ['start'] })])],
  ]);
  assert.deepEqual(type(l, 'Core.Order.Line'), files('Sources/Core/b/Line.swift'));
  assert.deepEqual(type(l, 'Core.Low'), 'outside');
  assert.deepEqual(type(l, 'Kit.Lost'), 'outside');
  assert.deepEqual(value(l, 'Foundation::Date.start'), files(A));
});

test('files in no target: a macro is the own one, and a type one of them adds to a type of a module is its', () => {
  const l = lookup([[CORE, record([pub('Order')])], [NO_A, record([decl('Mix', 'macro'), decl('extension Order+Line')], [ext('Order')], { imports: imports('Core') })], [NO_B, record([decl('Mix', 'macro')])], [NO_USE, importing('Core')]]);
  assert.deepEqual(l.resolve('Mix', 'swift-macro', NO_A, ''), files(NO_A));
  assert.deepEqual(type(l, 'Order.Line', NO_USE), files(NO_A));
});

test('Self.x where the extended name has a type in each branch of an #if and none has x', () => {
  const l = lookup([[A, record([decl('One'), decl('Two'), decl('Both', 'typealias', { alias: ['One'] }), decl('Both', 'typealias', { alias: ['Two'] })])], [C, record([], [ext('Both')])]]);
  assert.deepEqual(value(l, 'Self.Gone.x', C, 'extension Both'), 'unfollowed');
});

test('the same answers whatever was asked before and however the files are ordered', () => {
  const entries = [
    [CORE, record([pub('Row'), pub('Tone', 'enum', { members: [{ name: 'gold', kind: 'case', access: 'public' }] })])],
    [OTHER, record([pub('Row'), pub('Tone')])],
    [KIT, record([], [], exported('Core'))],
    [A, record([decl('API', 'enum'), decl('Base', 'class', { supers: ['Shape'] }), decl('Base+Style')])],
    [B, record([decl('extension API+V2', 'enum'), decl('extension API.V2+Req'), decl('Shape', 'protocol')], [ext('API'), ext('API.V2')])],
    [C, record([decl('Sub', 'class', { supers: ['Base'] }), decl('Alias', 'typealias', { alias: ['API.V2'] })])],
    [USE, importing('Kit', 'Other')],
  ];
  const questions = [
    ['Style', 'swift-type', C, 'Sub'], ['API.V2.Req', 'swift-type', USE, ''], ['Alias.Req', 'swift-type', USE, ''], ['Row', 'swift-value', USE, ''], ['Tone.gold', 'swift-value', USE, ''],
    ['Shape', 'swift-type', C, ''], ['V2', 'swift-type', B, 'extension API'], ['Self.Style', 'swift-value', C, 'Sub'], ['Sub.Style', 'swift-value', USE, ''], ['Req', 'swift-type', B, 'extension API.V2'],
  ];
  const run = (order, turn) => {
    const l = lookup(order);
    const answers = new Map();
    for (const i of turn) answers.set(i, l.resolve(...questions[i]));
    return questions.map((_, i) => answers.get(i));
  };
  const forward = questions.map((_, i) => i);
  const expected = run(entries, forward);
  assert.deepEqual(expected[0], files(A));
  assert.deepEqual(expected[1], files(B));
  for (const order of [entries, [...entries].reverse(), [...entries.slice(3), ...entries.slice(0, 3)]]) {
    for (const turn of [forward, [...forward].reverse(), [...forward.slice(5), ...forward.slice(0, 5)]]) assert.deepEqual(run(order, turn), expected);
  }
  for (const i of forward) assert.deepEqual(run(entries, [i, ...forward])[i], expected[i]);
});

test('twice as many records and questions look at about twice as many declarations', () => {
  const steps = (count) => {
    const entries = [[CORE, record([pub('Shared', 'struct', { members: [{ name: 'one', access: 'public' }] })])], [A, record([], [], exported('Core'))]];
    for (let i = 0; i < count; i++) {
      entries.push([`Sources/App/e/E${i}.swift`, record([decl(`T${i}`, 'class', { supers: ['Shared'] }), decl(`T${i}+In`)])]);
      entries.push([`App/n/N${i}.swift`, record([decl(`N${i}`)], [], exported('Core'))]);
    }
    const l = lookup(entries);
    for (let i = 0; i < count; i++) {
      assert.deepEqual(type(l, 'In', `Sources/App/e/E${i}.swift`, `T${i}`), files(`Sources/App/e/E${i}.swift`));
      assert.deepEqual(value(l, 'Shared.one', `Sources/App/e/E${i}.swift`, `T${i}`), files(CORE));
      assert.deepEqual(type(l, 'Shared', `App/n/N${i}.swift`), files(CORE));
      assert.deepEqual(type(l, 'String', `App/n/N${i}.swift`), 'outside');
    }
    return l.steps;
  };
  const half = steps(400);
  const whole = steps(800);
  assert.ok(half > 800, `the count is not empty: ${half}`);
  assert.ok(whole < half * 2.3, `${half} steps for 400 files of each kind and ${whole} for 800`);
});

// Each answer in the next two tests is that of swiftc 6.4.4, on the same modules as text.
test('one type under one name from several modules is the one the file imports first, the type itself or an alias', () => {
  const alias = (name, target) => pub(name, 'typealias', { alias: [target] });
  const reach = (path) => ({ path, attributes: ['_exported'] });
  const M1 = 'Sources/M1/M1.swift', M2 = 'Sources/M2/M2.swift';
  const manifests = { 'Package.swift': manifest(['App', 'Core', 'Kit', 'Net', 'M1', 'M2']) };
  const of = (own, more = []) => lookup([
    [CORE, record([pub('Lang', 'struct', { members: [{ name: 'x', access: 'public' }] }), pub('Lang+Inner'), pub('Other'), pub('Far'), pub('Extra')])],
    [KIT, record([alias('Lang', 'Core::Lang'), alias('Other', 'Int'), alias('Far', 'Core::Lang')], [], { imports: imports('Core') })],
    [NET, record([alias('Lang', 'Kit::Lang')], [], { imports: imports('Kit') })],
    [M1, record([], [], { imports: [reach('Core')] })],
    [M2, record([], [], { imports: [reach('Kit')] })],
    [USE, record([], [], { imports: own })], ...more,
  ], { manifests });
  for (const [own, first] of [[['Core', 'Kit'], CORE], [['Kit', 'Core'], KIT], [['Core', 'Net', 'Kit'], CORE], [['Net', 'Core', 'Kit'], NET], [['Kit', 'Net'], KIT], [['M2', 'Core'], CORE], [['M1', 'Kit'], KIT], [['M2', 'Core', 'Kit'], CORE]]) {
    const l = of(imports(...own));
    for (const form of ['swift-type', 'swift-value', 'swift-extended']) assert.deepEqual(l.resolve('Lang', form, USE, ''), files(first), `${own} ${form}`);
    assert.deepEqual([value(l, 'Lang.x'), type(l, 'Lang.Inner')], [files(CORE), files(CORE)], 'what follows is read in the type');
  }
  const testable = of([{ path: 'Core', attributes: [] }, { path: 'Kit', attributes: ['testable'] }]);
  assert.deepEqual(type(testable, 'Lang'), files(CORE), '@testable changes no order');
  const l = of(imports('Core', 'Kit'));
  assert.deepEqual([type(l, 'Other'), type(l, 'Far')], [ambiguous(CORE, KIT), ambiguous(CORE, KIT)], 'an alias of something else');
  assert.deepEqual(type(of(imports('M1', 'M2')), 'Lang'), ambiguous(CORE, KIT), 'no import of the file itself gives it');
  assert.deepEqual(type(of([reach('Kit'), ...imports('Core')], [[A, record([], [], { imports: [reach('Core')] })]]), 'Lang'), files(KIT), 'its own imports come before those of its module');
});

test('of two imports of one name alone the first counts, and an import of another name does not', () => {
  const core = [CORE, record([pub('Lang'), pub('Extra')])];
  const kit = [KIT, record([pub('Lang', 'typealias', { alias: ['Core::Lang'] })], [], { imports: imports('Core') })];
  const of = (...own) => lookup([core, kit, [USE, record([], [], { imports: own })]]);
  const struct = scoped('Core.Lang'), alias = scoped('Kit.Lang', 'typealias'), extra = scoped('Core.Extra');
  assert.deepEqual(type(of(struct, alias), 'Lang'), files(CORE));
  assert.deepEqual(type(of(extra, alias, struct), 'Lang'), files(KIT));
  assert.deepEqual(type(of(extra, ...imports('Kit', 'Core')), 'Lang'), files(KIT));
  assert.deepEqual(type(of(...imports('Kit'), struct), 'Lang'), files(CORE), 'the name alone before a whole module');
});

test('two types of one name behind a third module stay ambiguous, whatever the file imports first', () => {
  const l = lookup([
    [CORE, record([pub('Lang')])],
    [KIT, record([pub('Lang', 'typealias', { alias: ['Core::Lang'] })], [], { imports: imports('Core') })],
    [NET, record([], [], { imports: [{ path: 'Core', attributes: ['_exported'] }, { path: 'Kit', attributes: ['_exported'] }] })],
    [USE, importing('Kit', 'Core', 'Net')],
  ]);
  assert.deepEqual(type(l, 'Net::Lang'), ambiguous(CORE, KIT));
});

test('two types of one name of which one is more than the other stay ambiguous, and so does one that cannot be told', () => {
  const of = (alias, more = {}) => type(lookup([
    [CORE, record([pub('Lang', 'protocol'), pub('Extra', 'protocol')])],
    [KIT, record([pub('Lang', 'typealias', { alias, ...more })], [], { imports: imports('Core') })],
    [USE, importing('Kit', 'Core')],
  ]), 'Lang');
  assert.deepEqual(of(['Core::Lang']), files(KIT));
  assert.deepEqual(of(['Core::Lang', 'Codable']), ambiguous(CORE, KIT), 'and a type of a library');
  assert.deepEqual(of(['Core::Lang', 'Core::Extra']), ambiguous(CORE, KIT), 'and another type');
  assert.deepEqual(of(['Core::Lang', 'Core::Lang.Missing']), ambiguous(CORE, KIT), 'and one that cannot be told');
});

test('an import that names several modules does not say which of two types of one name comes first', () => {
  const at = (p) => `${p}/Sources/Core/C.swift`;
  const alias = record([pub('Lang', 'typealias', { alias: ['Base::Lang'] })], [], { imports: imports('Base') });
  const l = lookup([
    [at('a'), alias], [at('b'), alias], ['c/Sources/Base/B.swift', record([pub('Lang')])],
    ['use/x.swift', record([], [], { imports: [scoped('Core.Lang', 'typealias')] })],
  ], { manifests: { 'a/Package.swift': manifest(['Core'], ['../c']), 'b/Package.swift': manifest(['Core'], ['../c']), 'c/Package.swift': manifest(['Base']) } });
  assert.deepEqual(type(l, 'Lang', 'use/x.swift'), ambiguous(at('a'), at('b')));
});

test('a member named on a type is the type\'s own, or a method; in a key path it may be one of a value', () => {
  const l = lookup([
    [A, record([decl('Order')])],
    [B, record([], [ext('Order', { members: [{ name: 'total', static: false }, { name: 'shared' }, { name: 'save', kind: 'func', static: false }] })])],
    [C, record([], [ext('Duration', { members: [{ name: 'seconds', static: false }, { name: 'zero' }] })])],
    [USE, record()],
  ]);
  assert.deepEqual(value(l, 'Order.shared'), files(B));
  assert.deepEqual(value(l, 'Order.save'), files(B));
  assert.deepEqual(value(l, 'Order.total'), files(A));
  assert.deepEqual(l.resolve('Order.total', 'swift-key-path', USE, ''), files(B));
  assert.equal(value(l, 'Duration.seconds'), 'outside');
  assert.deepEqual(value(l, 'Duration.zero'), files(C));
  assert.deepEqual(l.resolve('Duration.seconds', 'swift-key-path', USE, ''), files(C));
});

// The answers are those of the index of swiftc 6.4.4.
test('a key path names the member of a value and not the one of the type', () => {
  const l = lookup([
    [A, record([decl('Order'), decl('Impl', 'struct', { supers: ['Kept'] }), decl('Kept', 'protocol')])],
    [B, record([], [ext('Order', { members: [{ name: 'both', static: false }, { name: 'made', kind: 'func', static: false }] }), ext('Kept', { members: [{ name: 'mark', static: false }] }), ext('String', { members: [{ name: 'kp', static: false }] })])],
    [C, record([], [ext('Order', { members: ['both', { name: 'made', kind: 'func' }] }), ext('Impl', { members: ['mark'] }), ext('String', { members: ['kp', 'count'] })])],
    [USE, record()],
  ]);
  const path = (written) => l.resolve(written, 'swift-key-path', USE, '');
  assert.deepEqual([path('Order.both'), path('Order.made'), path('Impl.mark'), path('String.kp')], [files(B), files(B), files(B), files(B)]);
  assert.deepEqual([value(l, 'Order.both'), value(l, 'Impl.mark'), value(l, 'String.kp')], [files(C), files(C), files(C)]);
  // `count` is the library's.
  assert.equal(path('String.count'), 'outside');
});

test('of two types one name may be, the one with a member of the asked kind is taken, through a module that passes both on too', () => {
  const both = (name, more) => [name, record([{ ...pub('Row'), members: [{ name: 'total', kind: 'value', access: 'public', ...more }] }])];
  const files2 = [both(CORE, { static: true }), both(OTHER, {})];
  const l = lookup([...files2, [USE, importing('Core', 'Other')]]);
  assert.deepEqual(value(l, 'Row.total'), files(CORE));
  assert.deepEqual(l.resolve('Row.total', 'swift-key-path', USE, ''), files(OTHER));
  const through = lookup([...files2, ['Sources/Kit/a/Kit.swift', record([], [], { imports: [{ path: 'Core', attributes: ['_exported'] }, { path: 'Other', attributes: ['_exported'] }] })], [USE, importing('Kit')]]);
  assert.deepEqual(value(through, 'Kit.Row.total'), files(CORE));
  assert.deepEqual(through.resolve('Kit.Row.total', 'swift-key-path', USE, ''), files(OTHER));
});

test('Self.x in an extension that says what `Self` must be asks for the same kind', () => {
  const l = lookup([
    [A, record([decl('Kept', 'protocol'), decl('Held', 'protocol')])],
    [B, record([], [ext('Kept', { members: ['one', { name: 'two', static: false }] }), ext('Collection', { members: [{ name: 'size', static: false }] }), ext('Sequence', { members: [{ name: 'span', static: false }] })])],
    [C, record([], [ext('Kept', { members: [{ name: 'one', static: false }, 'two'] })])],
    [USE, record([], [ext('Held', { selfTypes: ['Kept'] }), ext('Collection', { selfTypes: ['Kept'] }), ext('Kept', { selfTypes: ['Sequence'] })])],
  ]);
  const inside = (written, form, within) => l.resolve(written, form, USE, `extension ${within}`);
  assert.deepEqual([inside('Self.one', 'swift-value', 'Held where Kept'), inside('Self.two', 'swift-value', 'Held where Kept')], [files(B), files(C)]);
  assert.deepEqual([inside('Self.one', 'swift-key-path', 'Held where Kept'), inside('Self.two', 'swift-key-path', 'Held where Kept')], [files(C), files(B)]);
  assert.deepEqual([inside('Self.size', 'swift-key-path', 'Collection where Kept'), inside('Self.span', 'swift-key-path', 'Kept where Sequence')], [files(B), files(B)]);
  assert.equal(inside('Self.size', 'swift-value', 'Collection where Kept'), 'outside');
  assert.deepEqual(inside('Self.span', 'swift-value', 'Kept where Sequence'), files(A));
});

test('a member of the type itself comes before a method of a value, wherever it is inherited from', () => {
  const l = lookup([
    [A, record([decl('Impl', 'struct', { supers: ['Kept'] }), decl('Kept', 'protocol'), decl('View', 'class', { supers: ['NSView'] })])],
    [B, record([], [ext('Impl', { members: [{ name: 'go', kind: 'func', static: false }, { name: 'save', kind: 'func', static: false }, { name: 'both', kind: 'func', static: false }] }), ext('View', { members: [{ name: 'tap', kind: 'func', static: false }] })])],
    [C, record([], [ext('Kept', { members: [{ name: 'go', kind: 'func' }, { name: 'save', kind: 'func', static: false }, { name: 'far', kind: 'func', static: false }] }), ext('Impl', { members: [{ name: 'both', kind: 'func' }] })])],
    [USE, record()],
  ]);
  assert.deepEqual([value(l, 'Impl.go'), value(l, 'Impl.both')], [files(C), files(C)]);
  assert.deepEqual([value(l, 'Impl.save'), value(l, 'Impl.far')], [files(B), files(C)]);
  // What `NSView` may hold does not take the method away: it is the nearer one.
  assert.deepEqual(value(l, 'View.tap'), files(B));
});

test('the environment is the one the repository declares, where it declares one the file sees', () => {
  const l = lookup([
    [A, record([decl('EnvironmentValues', 'struct', { members: [{ name: 'padding', static: false }] }), decl('FocusedValues')])],
    [C, record([], [ext('EnvironmentValues', { members: ['act'] })])],
    [B, record([], [ext('EnvironmentValues', { members: [{ name: 'act', static: false }] }), ext('FocusedValues', { members: [{ name: 'card', static: false }] })])],
    [USE, record()],
  ]);
  const env = (written) => l.resolve(written, 'swift-environment', USE, '');
  assert.deepEqual([env('padding'), env('act'), env('FocusedValues.card')], [files(A), files(B), files(B)]);
  const outside = lookup([[B, record([], [ext('FocusedValues', { members: [{ name: 'card', static: false }] })])], [USE, record()]]);
  assert.deepEqual(outside.resolve('FocusedValues.card', 'swift-environment', USE, ''), files(B));
  const library = lookup([[A, record([], [ext('EnvironmentValues', { members: ['act'] })])], [B, record([], [ext('EnvironmentValues', { members: [{ name: 'act', static: false }] })])], [USE, record()]]);
  assert.deepEqual(library.resolve('act', 'swift-environment', USE, ''), files(B));
  assert.equal(outside.resolve('card', 'swift-environment', USE, ''), 'outside');
});

test('Self.x takes no member of a value', () => {
  const l = lookup([
    [A, record([decl('Order')])],
    [B, record([], [ext('Order', { members: [{ name: 'total', static: false }, { name: 'shared' }] })])],
  ]);
  assert.deepEqual(value(l, 'Self.shared', A, 'Order'), files(B));
  assert.deepEqual(value(l, 'Self.total', A, 'Order'), files(A));
});

// Each answer below is that of swiftc 6.4.4, on the same declarations as text.
test('step 1: a supertype from outside that brings no name of that kind does not hide the repository type', () => {
  const l = lookup([
    [A, record([pub('Element'), pub('Output'), pub('RawValue'), pub('Content'), pub('Body'), pub('Context')])],
    [B, record([decl('Model', 'typealias', { alias: ['Codable', 'Sendable'] }), decl('Own', 'protocol'), decl('Mine', 'protocol', { supers: ['Equatable'] })])],
    [USE, record([
      decl('Plain', 'struct', { supers: ['Equatable', 'Sendable', 'Swift.Error'] }),
      decl('Both', 'struct', { supers: ['Model'] }),
      decl('Through', 'struct', { supers: ['Mine'] }),
      decl('Raw', 'enum', { supers: ['String', 'CodingKey'] }),
      decl('Seq', 'struct', { supers: ['Equatable', 'Sequence'] }),
      decl('Foreign', 'struct', { supers: ['Equatable', 'Drawable'] }),
      decl('Qualified', 'struct', { supers: ['Other.Sendable'] }),
      decl('Shown', 'struct', { supers: ['View'] }),
    ], [ext('Equatable'), ext('Sequence'), ext('Int'), ext('Plain', { selfTypes: [] })], { imports: imports('SwiftUI') })],
  ]);
  for (const within of ['Plain', 'Both', 'Through', 'extension Equatable']) {
    assert.deepEqual(type(l, 'Output', USE, within), files(A), within);
    assert.deepEqual(value(l, 'Element', USE, within), files(A), within);
  }
  assert.deepEqual(type(l, 'Output', USE, 'Raw'), files(A));
  assert.deepEqual(type(l, 'RawValue', USE, 'Raw'), 'unfollowed');
  assert.deepEqual(type(l, 'Element', USE, 'Seq'), 'unfollowed');
  assert.deepEqual(type(l, 'Output', USE, 'Seq'), files(A));
  assert.deepEqual(type(l, 'Element', USE, 'extension Sequence'), 'outside');
  assert.deepEqual(type(l, 'Output', USE, 'extension Sequence'), files(A));
  assert.deepEqual(type(l, 'Output', USE, 'extension Int'), 'outside', 'a type that is not on the table');
  for (const within of ['Foreign', 'Qualified']) assert.deepEqual(type(l, 'Output', USE, within), 'unfollowed', within);
  assert.deepEqual(type(l, 'Body', USE, 'Shown'), 'unfollowed');
  assert.deepEqual(type(l, 'Content', USE, 'Shown'), files(A));
});

test('step 1: a protocol of the repository, and a name of the table no file imports, do not use the table', () => {
  const l = lookup([
    [A, record([pub('Output'), pub('Context')])],
    [B, record([decl('Equatable', 'protocol', { supers: ['Drawable'] })])],
    [USE, record([decl('Mine', 'struct', { supers: ['Equatable'] }), decl('Unseen', 'struct', { supers: ['View'] })])],
  ]);
  assert.deepEqual(value(l, 'Output', USE, 'Mine'), 'unfollowed');
  assert.deepEqual(type(l, 'Output', USE, 'Unseen'), 'unfollowed', 'View without import SwiftUI may be any');
});

test('step 1: a name a supertype brings that is in no older list is silent too', () => {
  const l = lookup([
    [A, record([pub('Coordinator'), pub('AllCases')])],
    [USE, record([decl('Host', 'struct', { supers: ['UIViewRepresentable'] }), decl('All', 'enum', { supers: ['CaseIterable'] }), decl('Other', 'struct', { supers: ['Equatable'] })], [], { imports: imports('SwiftUI') })],
  ]);
  assert.deepEqual(type(l, 'Coordinator', USE, 'Host'), 'unfollowed');
  assert.deepEqual(type(l, 'AllCases', USE, 'All'), 'unfollowed');
  assert.deepEqual(type(l, 'Coordinator', USE, 'Other'), files(A));
});

/** `n` extensions of which each can be bound only once the one before it is: `extension T0` declares what `T1` stands for, and so on. */
function extensionChain(n) {
  const declarations = [pub('T0')];
  const extensions = [];
  for (let i = 1; i <= n; i++) {
    extensions.push(ext(`T${i - 1}`));
    declarations.push(pub(`extension T${i - 1}+Next${i}`, 'typealias', { alias: ['T0'] }), pub(`T${i}`, 'typealias', { alias: [`T${i - 1}.Next${i}`] }));
  }
  return [[A, record(declarations, extensions)]];
}

test('extensions that wait for one another are bound, and past the last round what they declare is unfollowed', () => {
  const short = lookup(extensionChain(20));
  assert.deepEqual(type(short, 'T19.Next20', A), files(A));
  const long = lookup(extensionChain(200));
  assert.deepEqual(type(long, 'T19.Next20', A), files(A));
  assert.deepEqual(type(long, 'T150.Next151', A), 'unfollowed');
  assert.deepEqual(type(long, 'T0.Next200', A), 'unfollowed');
});

test('a long chain of extensions costs its first use in proportion to its length', async () => {
  const run = (n) => () => {
    const l = lookup(extensionChain(n));
    return counted(() => type(l, 'T1', A));
  };
  await assertLinear(run(250), run(2000));
});

test('a chain of aliases is followed once, in whichever order its names are asked', async () => {
  const run = (n, turn) => () => {
    const declarations = [pub('A0'), pub('A0+In')];
    for (let i = 1; i < n; i++) declarations.push(pub(`A${i}`, 'typealias', { alias: [`A${i - 1}`] }));
    const l = lookup([[A, record(declarations)]]);
    const asked = turn(Array.from({ length: n }, (_, i) => i));
    return counted(() => {
      for (const i of asked) assert.deepEqual(type(l, `A${i}.In`, A), files(A));
    });
  };
  for (const turn of [(all) => all, (all) => all.reverse()]) await assertLinear(run(250, turn), run(2000, turn));
});

const val = (name, more = {}) => decl(name, 'value', more);

test('a name alone that the file itself declares as a value is the file\'s own, at the top and in a type around', () => {
  const l = lookup([
    [A, record([decl('MAX')])],
    [USE, record([val('SIZE'), decl('Make', 'func'), decl('Box', 'struct', { members: ['LIMIT', { name: 'Inner', static: false }] }), decl('Kind', 'enum', { members: [{ name: 'MAX', kind: 'case' }] })])],
  ]);
  for (const [name, within] of [['SIZE', ''], ['Make', ''], ['SIZE', 'Box'], ['LIMIT', 'Box'], ['Inner', 'Box'], ['MAX', 'Kind']]) assert.deepEqual(value(l, name, USE, within), files(USE), `${name} in ${within}`);
  assert.deepEqual(type(l, 'MAX', USE, 'Kind'), files(A), 'in the place of a type a case hides nothing');
});

// Each answer about a constant, a function or a module of one name with a type is that of swiftc 6.4.3.
test('what follows a constant of the file is the file\'s too, however long the name', () => {
  const l = lookup([
    [CORE, record([pub('SIZE'), pub('Make')])],
    [A, record([decl('Order', 'struct', { members: ['LIMIT'] })])],
    [USE, record([val('SIZE'), val('Core'), decl('Make', 'func'), decl('Box', 'struct', { members: ['LIMIT', { name: 'Run', kind: 'func' }] }), decl('Kind', 'enum', { members: [{ name: 'MAX', kind: 'case' }] })], [], { imports: imports('Core') })],
  ]);
  for (const [name, within] of [['SIZE.bitWidth', ''], ['SIZE.a.b', 'Box'], ['LIMIT.bitWidth', 'Box'], ['MAX.hashValue', 'Kind'], ['Core.SIZE', '']]) assert.deepEqual(value(l, name, USE, within), files(USE), `${name} in ${within}`);
  assert.deepEqual(value(l, 'Make'), files(USE));
  assert.deepEqual(value(l, 'Make.shared'), 'unfollowed', 'a function has no member, so the compiler takes the type Core has');
  assert.deepEqual(value(l, 'Run.shared', USE, 'Box'), 'unfollowed');
  assert.deepEqual(type(l, 'SIZE.In'), files(CORE), 'a constant hides nothing in the place of a type');
  assert.deepEqual(value(l, 'Order.LIMIT'), files(A));
  assert.deepEqual(value(l, 'Order.LIMIT.bitWidth'), 'unfollowed', 'the first part is a type');
  assert.deepEqual(value(l, 'Box.LIMIT.bitWidth'), 'unfollowed');
  assert.deepEqual(value(l, 'Self.LIMIT.bitWidth', USE, 'Box'), 'unfollowed');
});

test('a value of another file, alone or beside one of the file, stays unfollowed', () => {
  const l = lookup([
    [A, record([val('THERE'), decl('Both', 'func'), decl('Box', 'struct')], [ext('Box', { members: ['FAR', 'HALF'] })])],
    [USE, record([decl('Both', 'func')], [ext('Box', { members: ['HALF'] })])],
  ]);
  assert.deepEqual(value(l, 'THERE'), 'unfollowed');
  assert.deepEqual(value(l, 'Both'), 'unfollowed');
  assert.deepEqual(value(l, 'FAR', USE, 'extension Box'), 'unfollowed');
  assert.deepEqual(value(l, 'HALF', USE, 'extension Box'), 'unfollowed');
  assert.deepEqual(value(l, 'THERE.bitWidth'), 'unfollowed');
  assert.deepEqual(value(l, 'HALF.bitWidth', USE, 'extension Box'), 'unfollowed');
});

test('in a file of no target its own value is its own, beside another file\'s too', () => {
  const l = lookup([[NO_A, record([decl('SIZE', 'func'), val('THERE')])], [NO_USE, record([val('SIZE')])]]);
  for (const name of ['SIZE', 'SIZE.bitWidth']) assert.deepEqual(value(l, name, NO_USE), files(NO_USE));
  assert.deepEqual(value(l, 'THERE', NO_USE), 'unfollowed');
});

test('a value of the file does not answer past a supertype that cannot be told or may hide the name', () => {
  const l = lookup([[USE, record([val('Element'), val('SIZE'), decl('Row', 'struct', { supers: ['Sequence'] }), decl('Lost', 'class', { supers: ['Core.Gone'] })])]]);
  assert.deepEqual(value(l, 'Element', USE, 'Row'), 'unfollowed');
  assert.deepEqual(value(l, 'Element.x', USE, 'Row'), 'unfollowed');
  assert.deepEqual(value(l, 'SIZE', USE, 'Row'), files(USE));
});

test('a value of the file does not answer where what Self must be cannot be told', () => {
  const l = lookup([[USE, record([decl('P', 'protocol'), decl('Q', 'protocol')], [ext('P', { members: ['SIZE'] }), ext('P', { selfTypes: ['Q.Gone'], members: ['SIZE'] })])]]);
  assert.deepEqual(value(l, 'SIZE', USE, 'extension P'), files(USE));
  assert.deepEqual(value(l, 'SIZE', USE, 'extension P where Q.Gone'), 'unfollowed');
});

test('a value of the file does not answer where another type asked beside it may hold a type of the name, and a type found is not lost so', () => {
  const l = lookup([[A, record([decl('Q', 'protocol', { unseen: ['SIZE'] })])], [USE, record([decl('P', 'protocol'), decl('extension P+Row')], [ext('P', { members: ['SIZE'] }), ext('P', { selfTypes: ['Q'] }), ext('P', { selfTypes: ['Q.Gone'] })])]]);
  assert.deepEqual(value(l, 'SIZE', USE, 'extension P where Q'), 'unfollowed');
  assert.deepEqual(value(l, 'Row', USE, 'extension P where Q.Gone'), files(USE));
});

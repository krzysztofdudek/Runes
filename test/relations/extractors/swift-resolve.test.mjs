// The order of lookup on records written by hand. The numbers are the cases of section 7 of the note on Swift's semantics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listedFileView } from '@chrisdudek/runes/relations';
import { makeSwiftLookup } from '../../../dist/relations/extractors/swift-resolve.mjs';
import { makeSwiftModules } from '../../../dist/relations/extractors/swift-modules-resolve.mjs';
import { decl, ext, record } from '../../helpers/swift-records.mjs';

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

test('step 1: a supertype from outside does not end the search, and hides its parameter names', () => {
  const l = lookup([
    [A, record([decl('Place'), decl('Element')])],
    [B, record([decl('extension Card+Place')], [ext('Card')])],
    [C, record([decl('Card'), decl('Card+Found', 'struct', { supers: ['Equatable'] }), decl('extension NSView+Frame')], [ext('NSView')])],
    [D, record([decl('Panel', 'class', { supers: ['NSView'] })])],
  ]);
  assert.deepEqual(type(l, 'Place', C, 'Card+Found'), files(B));
  assert.deepEqual(type(l, 'Frame', D, 'Panel'), files(C), 'the types the repository added to it');
  assert.deepEqual(type(l, 'Element', D, 'Panel'), 'outside');
  assert.deepEqual(type(l, 'Element', D), files(A));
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
  assert.deepEqual(value(l, 'Text', B, 'Kind'), 'unfollowed');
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
    [B, record([], [ext('EnvironmentValues', { members: ['act'] }), ext('SwiftUI.EnvironmentValues', { members: ['tone'] })], { imports: imports('SwiftUI') })],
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

test('two files of one owner and of two: all files are answered, owners are not asked', () => {
  const l = lookup([[A, record([decl('Kind')])], [B, record([decl('Kind')])], [USE, record()]]);
  assert.deepEqual(type(l, 'Kind'), files(A, B));
});

test('names written with backticks that hold a dot or a colon', () => {
  const l = lookup([[A, record([decl('a\\.b')])], [USE, record()]]);
  assert.deepEqual(type(l, 'a\\.b'), files(A));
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

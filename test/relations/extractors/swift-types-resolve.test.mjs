// The types of records put together. The numbers are the cases of section 7 of the note on Swift's semantics, written here as records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSwiftTypes } from '../../../dist/relations/extractors/swift-types-resolve.mjs';
import { swiftWritten } from '../../../dist/relations/extractors/swift-facts.mjs';
import { decl, ext, record, lookup, filesOf } from '../../helpers/swift-records.mjs';

const of = (...entries) => lookup(makeSwiftTypes, entries);
const TYPE = { protocols: false, values: false };
const EXPRESSION = { protocols: true, values: true };
const a = 'Sources/App/a/A.swift';
const b = 'Sources/App/b/B.swift';
const c = 'Sources/App/c/C.swift';
const d = 'Sources/App/d/D.swift';
const imports = (...paths) => ({ imports: paths.map((path) => ({ path, attributes: [] })) });
const top = (types, name, from = a, module = 'App') => types.top(module, name, from);

test('10: a type nested in an extension lives in the file of the extension', () => {
  const types = of([a, record([decl('Outer', 'enum')])], [b, record([decl('extension Outer+Inner')], [ext('Outer')])], [c, record()]);
  assert.deepEqual(filesOf(types.member(top(types, 'Outer'), 'Inner', c, TYPE)), [b]);
  assert.deepEqual(types.around(b, 'extension Outer')[0].types.map((t) => t.files), [[a]]);
});

test('11: a type added to a type of a library belongs to the repository', () => {
  const types = of([a, record([decl('extension Array+Page')], [ext('Array')])], [b, record()]);
  assert.deepEqual(filesOf(types.library('Array', 'Page', b)), [a]);
  assert.equal(types.around(a, 'extension Array')[0].library, 'Array');
  assert.deepEqual(types.around(a, 'extension Array')[0].types, []);
});

test('12: in the body of a type the nested type of an extension elsewhere is asked first', () => {
  const types = of([a, record([decl('Item')])], [b, record([decl('extension Box+Item')], [ext('Box')])], [c, record([decl('Box')])]);
  const [around] = types.around(c, 'Box');
  assert.deepEqual(filesOf(types.member(around.types[0], 'Item', c, TYPE)), [b]);
});

test('13: an extension of A.B opens B and not A', () => {
  const types = of(
    [a, record([decl('Item')])],
    [b, record([decl('API', 'enum'), decl('API+Item'), decl('API+V2', 'enum')])],
    [c, record([], [ext('API.V2', { members: [{ name: 'f', kind: 'func' }] })])],
  );
  const around = types.around(c, 'extension API.V2');
  assert.deepEqual(around.map((x) => x.types.map((t) => t.name)), [['V2']]);
  assert.equal(types.member(around[0].types[0], 'Item', c, TYPE).type, undefined);
});

test('14: a type nested in a superclass of another file is a member', () => {
  const types = of([a, record([decl('Style')])], [b, record([decl('Base', 'class'), decl('Base+Style')])], [c, record([decl('Sub', 'class', { supers: ['Base'] })])]);
  assert.deepEqual(filesOf(types.member(top(types, 'Sub'), 'Style', c, TYPE)), [b]);
});

test('15: the alias of a protocol extension is not a member in the place of a type of an adopting type', () => {
  const types = of(
    [a, record([decl('Theme')])],
    [b, record([decl('Shape', 'protocol'), decl('extension Shape+Theme', 'typealias', { alias: ['Int'] })], [ext('Shape')])],
    [c, record([decl('Square', 'struct', { supers: ['Shape'] })])],
  );
  assert.equal(types.member(top(types, 'Square'), 'Theme', c, TYPE).type, undefined);
  assert.deepEqual(filesOf(types.member(top(types, 'Square'), 'Theme', c, EXPRESSION)), [b]);
  assert.deepEqual(filesOf(types.member(top(types, 'Shape'), 'Theme', b, TYPE)), [b], 'inside the protocol it is');
});

test('17: an alias leads to its own file and what follows it is read in its type', () => {
  const types = of([a, record([decl('Order'), decl('Order+Line')])], [b, record([decl('Ticket', 'typealias', { alias: ['Order'] })])], [c, record()]);
  const ticket = top(types, 'Ticket', c);
  assert.deepEqual(ticket.files, [b]);
  assert.deepEqual(types.deref(ticket).types.map((t) => t.files), [[a]]);
  assert.deepEqual(filesOf(types.member(ticket, 'Line', c, TYPE)), [a]);
});

test('18: an alias called like its target does not find itself', () => {
  const types = of([a, record([decl('Order'), decl('Order+Line')])], [b, record([decl('Shop'), decl('Shop+Order', 'typealias', { alias: ['App.Order'] })])], [c, record()]);
  const alias = types.member(top(types, 'Shop'), 'Order', c, TYPE).type;
  assert.deepEqual(alias.files, [b]);
  assert.deepEqual(filesOf(types.member(alias, 'Line', c, TYPE)), [a]);
});

test('75: in a protocol and in its extension the associated type wins', () => {
  const types = of([a, record([decl('Item')])], [b, record([decl('Store', 'protocol'), decl('Store+Item', 'associatedtype'), decl('Big', 'protocol', { supers: ['Store'] })], [ext('Store')])]);
  for (const name of ['Store', 'Big']) assert.deepEqual(filesOf(types.member(top(types, name), 'Item', b, TYPE)), [b], name);
  assert.equal(types.around(b, 'extension Store')[0].types[0].kind, 'protocol');
});

test('76: a superprotocol written as an alias of A & B is searched through every part', () => {
  const types = of(
    [a, record([decl('Panes', 'protocol'), decl('Panes+Pane', 'associatedtype'), decl('Windows', 'protocol', { supers: ['Sendable'] }), decl('Windows+Window', 'associatedtype')])],
    [b, record([decl('Base', 'typealias', { alias: ['Panes', 'Windows'] })])],
    [c, record([decl('Window')])],
    [d, record([decl('Stub', 'protocol', { supers: ['Base'] })], [ext('Stub')])],
  );
  assert.deepEqual(types.deref(top(types, 'Base', d)).types.map((t) => t.name).sort(), ['Panes', 'Windows']);
  assert.deepEqual(filesOf(types.member(top(types, 'Stub'), 'Window', d, TYPE)), [a]);
});

test('77: the header of a type in an extension sees the members of the extended type', () => {
  const types = of(
    [a, record([decl('API', 'enum')])],
    [b, record([decl('extension API+Core', 'protocol'), decl('extension API+Core+Window', 'associatedtype')], [ext('API')])],
    [c, record([decl('Window')])],
    [d, record([decl('extension API+Alerts', 'protocol', { supers: ['Core'] })], [ext('API')])],
  );
  const alerts = types.member(top(types, 'API'), 'Alerts', d, TYPE).type;
  assert.deepEqual(filesOf(types.member(alerts, 'Window', d, TYPE)), [b]);
  assert.deepEqual(types.around(d, 'extension API+Alerts').map((x) => x.types.map((t) => t.name)), [['Alerts'], ['API']]);
});

const orders = (list) => list.length < 2 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));

test('78: an extension of a type that itself stands in an extension, in every order of the files', () => {
  const entries = [
    [a, record([], [ext('API.V2', { members: [{ name: 'f', kind: 'func' }] })])],
    [b, record([decl('extension API+V2', 'enum'), decl('extension API+V2+Req')], [ext('API')])],
    [c, record([decl('API', 'enum')])],
    [d, record([decl('Req')])],
  ];
  for (const order of orders(entries)) {
    const types = of(...order);
    const [around] = types.around(a, 'extension API.V2');
    assert.deepEqual(around.types.map((t) => t.files), [[b]]);
    assert.deepEqual(filesOf(types.member(around.types[0], 'Req', a, TYPE)), [b]);
  }
});

test('an extension of an extension of an extension, in every order of the files', () => {
  const entries = [
    [a, record([], [ext('API.V2.V3', { members: ['deep'] })])],
    [b, record([decl('extension API.V2+V3', 'enum')], [ext('API.V2')])],
    [c, record([decl('extension API+V2', 'enum')], [ext('API')])],
    [d, record([decl('API', 'enum')])],
  ];
  for (const order of orders(entries)) {
    const types = of(...order);
    assert.deepEqual(types.around(a, 'extension API.V2.V3')[0].types.map((t) => t.files), [[b]]);
  }
});

test('79: a type added to a library type is found by another extension of it', () => {
  const types = of(
    [a, record([decl('Page')])],
    [b, record([decl('extension Array+Page')], [ext('Array')])],
    [c, record([], [ext('Array', { members: [{ name: 'f', kind: 'func' }] })])],
  );
  assert.deepEqual(filesOf(types.library(types.around(c, 'extension Array')[0].library, 'Page', c)), [b]);
});

test('80: what a module adds to a type without public, only it sees', () => {
  const theme = 'Sources/Core/Theme.swift';
  const kit = 'Sources/Kit/Ext.swift';
  const role = 'Sources/App/a/Role.swift';
  const use = 'Sources/App/b/Use.swift';
  const make = (access) => of(
    [theme, record([decl('Theme', 'struct', { access: 'public' })])],
    [kit, record([decl('extension Theme+Role', 'struct', { access }), decl('Kit', 'struct', { access: 'public' })], [ext('Theme')], imports('Core'))],
    [role, record([decl('extension Theme+Role')], [ext('Theme')], imports('Core'))],
    [use, record([], [], imports('Core', 'Kit'))],
  );
  const inUse = make('internal');
  assert.deepEqual(filesOf(inUse.member(inUse.top('Core', 'Theme', use), 'Role', use, TYPE)), [role]);
  assert.deepEqual(filesOf(inUse.member(inUse.top('Core', 'Theme', kit), 'Role', kit, TYPE)), [kit]);
  const open = make('public');
  assert.deepEqual(filesOf(open.member(open.top('Core', 'Theme', use), 'Role', use, TYPE)), [role], 'its own module first');
});

test('a public type of a module is seen only where the module is imported, a package one only in its package', () => {
  const lib = 'Sources/Lib/L.swift';
  const use = 'Sources/App/a/A.swift';
  const other = 'Sources/App/b/B.swift';
  const testing = 'Sources/AppTests/T.swift';
  const entries = [
    [lib, record([decl('Open', 'struct', { access: 'public' }), decl('Shared', 'struct', { access: 'package' }), decl('Hidden'), decl('Mine', 'struct', { access: 'private' })])],
    [use, record([], [], imports('Lib'))],
    [other, record()],
    [testing, record([], [], { imports: [{ path: 'Lib', attributes: ['testable'] }] })],
  ];
  const seen = (types, from) => ['Open', 'Shared', 'Hidden', 'Mine'].filter((name) => types.top('Lib', name, from) !== undefined);
  assert.deepEqual(seen(of(...entries), use), ['Open', 'Shared']);
  assert.deepEqual(seen(of(...entries), other), []);
  assert.deepEqual(seen(of(...entries), testing), ['Open', 'Shared', 'Hidden']);
  assert.deepEqual(seen(of(...entries), lib), ['Open', 'Shared', 'Hidden', 'Mine']);
  const apart = lookup(makeSwiftTypes, entries, { packageOf: (file) => file === lib ? 'q' : 'p' });
  assert.deepEqual(seen(apart, use), ['Open']);
  assert.deepEqual(seen(apart, testing), ['Open', 'Shared', 'Hidden'], '@testable shows what is of another package too');
});

test('two imported modules that add a type of one name make the answer ambiguous', () => {
  const one = 'Sources/One/O.swift';
  const two = 'Sources/Two/T.swift';
  const use = 'Sources/App/a/A.swift';
  const role = () => record([decl('extension Theme+Role', 'struct', { access: 'public' })], [ext('Theme')], imports('App'));
  const types = of([use, record([decl('Theme', 'struct', { access: 'public' })], [], imports('One', 'Two'))], [one, role()], [two, role()]);
  const got = types.member(types.top('App', 'Theme', use), 'Role', use, TYPE);
  assert.equal(got.type, undefined);
  assert.deepEqual(got.ambiguous, [one, two]);
});

test('the two branches of an #if are one type of two files', () => {
  const types = of([a, record([decl('Kind')])], [b, record([decl('Kind')])]);
  assert.deepEqual(top(types, 'Kind', c).files, [a, b]);
});

test('two associated types of one name reached through two protocols are ambiguous', () => {
  const types = of(
    [a, record([decl('P', 'protocol'), decl('P+Item', 'associatedtype')])],
    [b, record([decl('Q', 'protocol'), decl('Q+Item', 'associatedtype')])],
    [c, record([decl('S', 'protocol', { supers: ['P', 'Q'] })])],
  );
  assert.deepEqual(types.member(top(types, 'S'), 'Item', c, TYPE).ambiguous, [a, b]);
});

test('86: a type declared in a function has members and no key others can write', () => {
  const types = of([a, record([decl('Response')])], [b, record([decl('local 1+Delegate', 'class'), decl('local 1+Delegate+Response', 'typealias', { alias: ['Int'] })])]);
  const [around] = types.around(b, 'local 1+Delegate');
  assert.deepEqual(filesOf(types.member(around.types[0], 'Response', b, TYPE)), [b]);
  assert.equal(top(types, 'Delegate', b), undefined);
  assert.equal(types.around(b, 'local 1+Delegate').length, 1);
});

test('an alias to itself ends', () => {
  const types = of([a, record([decl('A', 'typealias', { alias: ['A'] })])]);
  assert.deepEqual(types.deref(top(types, 'A')), { types: [], library: ['A'], outside: true, strangers: [{ written: 'A', file: a }] });
  assert.equal(types.member(top(types, 'A'), 'X', a, TYPE).outside, true);
});

test('two aliases of each other end, with no type', () => {
  const types = of([a, record([decl('A', 'typealias', { alias: ['B'] }), decl('B', 'typealias', { alias: ['A'] })])]);
  const got = types.deref(top(types, 'A'));
  assert.deepEqual(got.types, []);
  assert.equal(got.unfollowed, true);
});

test('two types that inherit each other end', () => {
  const types = of([a, record([decl('A', 'class', { supers: ['B'] })])], [b, record([decl('B', 'class', { supers: ['A'] }), decl('B+Inner')])]);
  assert.deepEqual(filesOf(types.member(top(types, 'A'), 'Inner', a, TYPE)), [b]);
  assert.equal(types.member(top(types, 'A'), 'Missing', a, TYPE).type, undefined);
  assert.equal(types.member(top(types, 'B'), 'Missing', a, EXPRESSION).type, undefined);
});

test('a chain of 20,000 superclasses does not overflow', () => {
  const declarations = [decl('C0', 'class'), decl('C0+Deep')];
  for (let i = 1; i < 20000; i++) declarations.push(decl(`C${i}`, 'class', { supers: [`C${i - 1}`] }));
  const types = of([a, record(declarations)]);
  assert.deepEqual(filesOf(types.member(top(types, 'C19999'), 'Deep', a, TYPE)), [a]);
});

test('a member that is no type is told apart, and does not hide a type in the place of a type', () => {
  const types = of([a, record([decl('Base', 'class'), decl('Base+Text')])], [b, record([decl('Sub', 'class', { supers: ['Base'], members: ['Text'] })])]);
  assert.deepEqual(filesOf(types.member(top(types, 'Sub'), 'Text', c, TYPE)), [a]);
  const inExpression = types.member(top(types, 'Sub'), 'Text', c, EXPRESSION);
  assert.deepEqual(inExpression.values.map((v) => [v.file, v.kind]), [[b, 'value']]);
  assert.equal(inExpression.type, undefined);
});

test('a supertype from outside is told, and a name a damaged body may hold stops the search', () => {
  const types = of([a, record([decl('A', 'class', { supers: ['NSView'] }), decl('B', 'struct', { unseen: ['Lost'] })])], [b, record([], [ext('B', { unseen: ['Gone'] })])]);
  assert.deepEqual(types.member(top(types, 'A'), 'Style', a, TYPE), { values: [], outside: true, strangers: [{ written: 'NSView', file: a }] });
  assert.deepEqual(types.member(top(types, 'B'), 'Lost', a, TYPE), { values: [], unfollowed: true });
  assert.deepEqual(types.member(top(types, 'B'), 'Gone', a, TYPE), { values: [], unfollowed: true });
});

test('an extension whose type cannot be told is neither bound nor of a library', () => {
  const types = of([a, record([decl('P', 'protocol'), decl('P+X', 'associatedtype'), decl('Q', 'protocol'), decl('Q+X', 'associatedtype'), decl('S', 'protocol', { supers: ['P', 'Q'] })])], [b, record([decl('extension S.X+N')], [ext('S.X')])]);
  const [around] = types.around(b, 'extension S.X');
  assert.deepEqual(around, { key: 'extension S.X', types: [], params: new Set(), unfollowed: true });
});

test('the type parameters of a type are read from its declarations, in its extensions too', () => {
  const types = of([a, record([decl('Box', 'struct', { params: ['Item'] })])], [b, record([], [ext('Box')])]);
  assert.deepEqual([...types.around(b, 'extension Box')[0].params], ['Item']);
});

test('values and macros of a module are apart from its types', () => {
  const types = of([a, record([decl('make', 'func'), decl('Keep', 'macro'), decl('total', 'value')])]);
  assert.deepEqual(types.values('App', 'make', b), [a]);
  assert.deepEqual(types.values('App', 'total', b), [a]);
  assert.deepEqual(types.macros('App', 'Keep', b), [a]);
  assert.equal(top(types, 'make', b), undefined);
  assert.equal(top(types, 'Keep', b), undefined);
});

test('a record that cannot be read is an unknown file', () => {
  const types = of([a, record([decl('A')])], [b, undefined]);
  assert.deepEqual([...types.unknown], [b]);
  assert.deepEqual(top(types, 'A', c).files, [a]);
});

test('5,000 extensions of one type take about twice the steps of 2,500', () => {
  const steps = (count) => {
    const entries = [[a, record([decl('T')])]];
    for (let i = 0; i < count; i++) entries.push([`Sources/App/e/E${i}.swift`, record([decl(`extension T+N${i}`)], [ext('T', { supers: [`P${i}`], members: [`m${i}`] })])]);
    const types = of(...entries);
    const type = top(types, 'T');
    for (let i = 0; i < count; i++) {
      assert.ok(types.member(type, `N${i}`, a, TYPE).type, `N${i}`);
      assert.equal(types.member(type, `m${i}`, a, EXPRESSION).values.length, 1);
    }
    types.member(type, 'none', a, EXPRESSION);
    return types.steps;
  };
  const half = steps(2500);
  const whole = steps(5000);
  assert.ok(whole < half * 2.2, `${half} steps for 2,500 and ${whole} for 5,000`);
});

test('an extension of a type an extension adds to a library type is bound, whichever comes first', () => {
  const added = record([decl('extension Array+Page')], [ext('Array')]);
  const more = record([decl('extension Array.Page+Inner')], [ext('Array.Page')]);
  for (const order of orders([[a, added], [b, more]])) {
    const types = of(...order);
    const [around] = types.around(b, 'extension Array.Page');
    assert.deepEqual(around.types.map((t) => t.files), [[a]]);
    assert.equal(types.around(b, 'extension Array.Page+Inner')[0].types.length, 1);
    assert.deepEqual(filesOf(types.member(around.types[0], 'Inner', b, TYPE)), [b]);
  }
});

test('a name a damaged file may declare at its top is told to those who may see it', () => {
  const lib = 'Sources/Lib/L.swift';
  const types = of([a, record([], [], { damaged: true, unseen: ['Lost'] })], [lib, record([], [], { damaged: true, unseen: ['Far'] })], [b, record([], [], imports('Lib'))], [c, record()]);
  assert.equal(types.unseen('App', 'Lost', c), true);
  assert.equal(types.unseen('App', 'Found', c), false);
  assert.equal(types.unseen('Lib', 'Far', b), true);
  assert.equal(types.unseen('Lib', 'Far', c), false);
});

test('a type in a function sees the types around the function, in a type and in an extension', () => {
  const types = of(
    [a, record([decl('Card'), decl('Card+Kind'), decl('Card+local 12+Row'), decl('Card+local 12+Row+In')])],
    [b, record([decl('extension Card+local 3+Row', 'class', { supers: ['Base'] })], [ext('Card')])],
    [c, record([decl('Base', 'class'), decl('Base+Style')])],
  );
  assert.deepEqual(types.around(a, 'Card+local 12+Row').map((x) => [x.key, x.types.map((t) => t.name)]), [['Card+local 12+Row', ['Row']], ['Card', ['Card']]]);
  const [row, card] = types.around(b, 'extension Card+local 3+Row');
  assert.deepEqual(filesOf(types.member(row.types[0], 'Style', b, TYPE)), [c]);
  assert.deepEqual(filesOf(types.member(card.types[0], 'Kind', b, TYPE)), [a]);
  assert.equal(types.member(row.types[0], 'In', b, TYPE).type, undefined, 'the other Row');
});

test('a supertype declared in the same function is found, and one that may be another type is not told', () => {
  const local = (more = []) => of([a, record([decl('local 2+Base', 'class'), decl('local 2+Base+Style'), decl('local 3+Low', 'class', { supers: ['Base'] })])], [b, record(more)]);
  const low = (types) => types.around(a, 'local 3+Low')[0].types[0];
  const alone = local();
  assert.deepEqual(filesOf(alone.member(low(alone), 'Style', a, TYPE)), [a]);
  const both = local([decl('Base', 'class'), decl('Base+Style')]);
  assert.deepEqual(both.member(low(both), 'Style', a, TYPE), { values: [], unfollowed: true });
});

test('an extension of a nested type has the type parameters of the types around it, and the body of a type only its own', () => {
  const types = of([a, record([decl('Box', 'struct', { params: ['Item'] }), decl('Box+Inner', 'struct', { params: ['K'] })])], [b, record([], [ext('Box.Inner')])]);
  assert.deepEqual([...types.around(b, 'extension Box.Inner')[0].params].sort(), ['Item', 'K']);
  assert.deepEqual(types.around(a, 'Box+Inner').map((x) => [...x.params]), [['K'], ['Item']]);
});

test('Swift.Array and Array are one type, and so are Foundation.Data and Data where Foundation is imported', () => {
  const types = of(
    [a, record([decl('extension Swift.Array+Page'), decl('extension Foundation.Data+Chunk')], [ext('Swift.Array'), ext('Foundation.Data')], imports('Foundation'))],
    [b, record([decl('extension Array+Row')], [ext('Array')])],
    [c, record([], [ext('Data'), ext('Swift::Array')])],
  );
  assert.equal(types.around(a, 'extension Swift.Array')[0].library, 'Array');
  assert.equal(types.around(c, 'extension Swift::Array')[0].library, 'Array');
  for (const name of ['Array', 'Swift.Array']) {
    assert.deepEqual(filesOf(types.library(name, 'Page', c)), [a], name);
    assert.deepEqual(filesOf(types.library(name, 'Row', c)), [b], name);
  }
  assert.deepEqual(filesOf(types.library(types.around(c, 'extension Data')[0].library, 'Chunk', c)), [a]);
  assert.equal(types.library('Foundation.Data', 'Chunk', c).type, undefined, 'c does not import Foundation');
});

test('a type of the repository called Array is not the library type', () => {
  const types = of([a, record([decl('Array'), decl('extension Swift.Array+Page')], [ext('Swift.Array')])], [b, record([decl('extension Array+Row')], [ext('Array')])]);
  assert.deepEqual(filesOf(types.member(top(types, 'Array'), 'Row', c, TYPE)), [b]);
  assert.equal(types.member(top(types, 'Array'), 'Page', c, TYPE).type, undefined);
  assert.equal(types.library('Swift.Array', 'Row', c).type, undefined);
  assert.deepEqual(filesOf(types.library('Swift.Array', 'Page', c)), [a]);
});

test('what the repository adds to a library type is found through an alias of it and in the types that inherit from it', () => {
  const types = of(
    [a, record([decl('Rows', 'typealias', { alias: ['Swift.Array'] }), decl('extension Rows+Page'), decl('extension NSObject+Style'), decl('extension NSObject+Mark', 'typealias', { alias: ['Int'] })], [ext('Rows'), ext('NSObject')])],
    [b, record([decl('Panel', 'class', { supers: ['NSObject'] }), decl('Low', 'class', { supers: ['Panel'] })])],
  );
  assert.deepEqual(filesOf(types.library('Array', 'Page', c)), [a]);
  assert.deepEqual(filesOf(types.member(top(types, 'Rows'), 'Page', c, TYPE)), [a]);
  assert.deepEqual(filesOf(types.member(top(types, 'Low'), 'Style', c, TYPE)), [a]);
  assert.equal(types.member(top(types, 'Low'), 'Mark', c, TYPE).type, undefined, 'an alias may be one of a protocol');
  assert.deepEqual(filesOf(types.member(top(types, 'Low'), 'Mark', c, EXPRESSION)), [a]);
});

test('an extension of an alias that an extension adds leads to the library type, whichever comes first', () => {
  const entries = [[a, record([decl('extension API.Num+Added')], [ext('API.Num')])], [b, record([decl('extension API+Num', 'typealias', { alias: ['Int'] })], [ext('API')])], [c, record([decl('API', 'enum')])]];
  for (const order of orders(entries)) assert.deepEqual(filesOf(of(...order).library('Int', 'Added', c)), [a]);
});

test('a parameter of the alias itself hides a type', () => {
  const types = of([a, record([decl('Order'), decl('Order+Line')])], [b, record([decl('Id', 'typealias', { alias: ['Order'], params: ['Order'] })])]);
  assert.deepEqual(types.deref(top(types, 'Id')), { types: [], library: [], outside: true, strangers: [{ written: '', file: b }] });
});

test('a name that is a type in one branch of an #if and an alias in the other keeps both, whichever comes first', () => {
  const alias = decl('Plat', 'typealias', { alias: ['Other'] });
  for (const both of [[alias, decl('Plat'), decl('Plat+In')], [decl('Plat'), decl('Plat+In'), alias]]) {
    const types = of([a, record([...both, decl('Other'), decl('Other+Far')])]);
    assert.deepEqual(types.deref(top(types, 'Plat')).types.map((t) => t.name).sort(), ['Other', 'Plat']);
    assert.deepEqual(filesOf(types.member(top(types, 'Plat'), 'In', b, TYPE)), [a]);
    assert.deepEqual(filesOf(types.member(top(types, 'Plat'), 'Far', b, TYPE)), [a]);
  }
});

test('a member another module adds is seen when any file of the module imports that module, and a type at its top is not', () => {
  const core = 'Sources/Core/Theme.swift';
  const kit = 'Sources/Kit/Ext.swift';
  const entries = (...more) => [
    [core, record([decl('Theme', 'struct', { access: 'public' })])],
    [kit, record([decl('extension Theme+Role', 'struct', { access: 'public' }), decl('extension Theme+Low'), decl('Kit', 'struct', { access: 'public' })], [ext('Theme')], imports('Core'))],
    [a, record([], [], imports('Core'))],
    ...more,
  ];
  const ask = (types, name) => filesOf(types.member(types.top('Core', 'Theme', a), name, a, TYPE));
  assert.equal(ask(of(...entries()), 'Role'), undefined, 'nobody imports Kit');
  const loaded = of(...entries([b, record([], [], { imports: [{ path: 'Kit', attributes: ['testable'] }] })]));
  assert.deepEqual(ask(loaded, 'Role'), [kit]);
  assert.equal(ask(loaded, 'Low'), undefined, '@testable of another file does not count');
  assert.equal(loaded.top('Kit', 'Kit', a), undefined);
});

test('an extension bound early moves when a later one brings a nearer type, in every order of the files', () => {
  const entries = [
    [a, record([decl('API', 'enum'), decl('API+Base', 'class'), decl('API+Base+Inner', 'class')])],
    [b, record([decl('extension API+Sub', 'class', { supers: ['Base'] })], [ext('API')])],
    [c, record([decl('extension API.Sub+Inner', 'class')], [ext('API.Sub')])],
    [d, record([decl('extension API.Sub.Inner+Deep')], [ext('API.Sub.Inner')])],
  ];
  for (const order of orders(entries)) assert.deepEqual(of(...order).around(d, 'extension API.Sub.Inner')[0].types.map((t) => t.files), [[c]]);
});

test('names that define each other in a circle get the same answer whatever was asked before', () => {
  const entries = [[a, record([decl('C', 'class', { supers: ['C.A'] }), decl('C+A', 'typealias', { alias: ['A.C'] }), decl('C+B', 'typealias', { alias: ['C.B'] })])]];
  const names = ['A', 'B', 'C'];
  const questions = names.flatMap((outer) => names.map((name) => [outer, name]));
  const answer = (types, [outer, name]) => {
    const got = types.member(top(types, 'C'), outer, a, TYPE);
    return JSON.stringify(got.type === undefined ? got : types.member(got.type, name, a, TYPE), (key, value) => (key === 'type' ? value.id : value));
  };
  const alone = questions.map((q) => answer(of(...entries), q));
  for (const first of questions) {
    const types = of(...entries);
    answer(types, first);
    assert.deepEqual(questions.map((q) => answer(types, q)), alone);
  }
});

test('a chain in which each extension needs the one before it takes the square of its length, not the cube', () => {
  const steps = (count) => {
    const entries = [];
    for (let i = 1; i <= count; i++) entries.push([`Sources/App/${String(count - i).padStart(3, '0')}.swift`, record([decl(`extension T${i - 1}+N`), decl(`T${i}`, 'typealias', { alias: [`T${i - 1}.N`] })], [ext(`T${i - 1}`)])]);
    const types = of([a, record([decl('T0')])], ...entries);
    assert.equal(types.deref(top(types, `T${count}`)).types.length, 1);
    return types.steps;
  };
  const half = steps(30);
  const whole = steps(60);
  assert.ok(whole < half * 4.5, `${half} steps for 30 and ${whole} for 60`);
});

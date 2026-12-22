import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeSwiftFacts, decodeSwiftFacts, swiftKey, swiftKeySegments, swiftWritten, swiftWrittenParts } from '../../../dist/relations/extractors/swift-facts.mjs';
import { decl, ext, record } from '../../helpers/swift-records.mjs';

const roundTrip = (facts) => assert.deepEqual(decodeSwiftFacts(encodeSwiftFacts(facts)), facts);

test('a file that states nothing takes three characters', () => {
  assert.equal(encodeSwiftFacts(record()), '[1]');
  roundTrip(record());
});

test('every field comes back as it went in', () => {
  const names = ['Order', 'Zażółć', '返金', 'returns zero when empty', 'a+b.c:d', 'x #[]"\'{}', '‎mark‏', '🎉', 'local 12', 'extension X'];
  for (const name of names) {
    const key = swiftKey([name, { local: 12 }, { extension: swiftWritten([name, name], name) }]);
    roundTrip(record([
      decl(key, 'typealias', { access: 'public', alias: [swiftWritten([name]), swiftWritten(['A', name], 'M')], supers: [swiftWritten([name])], params: [name], unseen: [name] }),
    ], [ext(swiftWritten([name]), { supers: [swiftWritten([name])], members: [name], unseen: [name] })], {
      damaged: true, unseen: [name], imports: [{ path: swiftWritten([name, name]), kind: 'struct', attributes: ['testable', '_exported'] }],
    }));
  }
});

test('every kind and every access comes back, of a declaration and of a member', () => {
  const kinds = ['struct', 'class', 'enum', 'actor', 'protocol', 'typealias', 'associatedtype', 'macro', 'func', 'value'];
  const accesses = ['private', 'internal', 'package', 'public'];
  const declarations = [];
  for (const kind of kinds) for (const access of accesses) declarations.push(decl(swiftKey([`${kind}${access}`]), kind, { access }));
  const members = [];
  for (const kind of ['value', 'func', 'case']) for (const access of accesses) members.push({ name: `${kind}${access}`, kind, access });
  roundTrip(record(declarations, [ext('A', { members })]));
  assert.deepEqual(decodeSwiftFacts(encodeSwiftFacts(record([decl('A', 'enum', { members })]))).declarations[0].members, members);
});

test('a record that cannot be read is no record', () => {
  const good = encodeSwiftFacts(record([decl('A', 'struct', { members: ['x'] })], [ext('B')], { imports: [{ path: 'M', attributes: [] }] }));
  assert.ok(decodeSwiftFacts(good));
  for (let length = 0; length < good.length; length++) assert.equal(decodeSwiftFacts(good.slice(0, length)), undefined, `cut at ${length}`);
  const bad = [
    'null', '{}', '[]', '[2]', '["1"]', '[1,2]', '[1,0,"x"]', '[1,0,[1]]', '[1,0,0,0,0,0,0]',
    '[1,0,0,[["M",9]]]', '[1,0,0,[["M",0,"testable"]]]', '[1,0,0,[[""]]]',
    '[1,0,0,0,[["A"]]]', '[1,0,0,0,[["A","zz"]]]', '[1,0,0,0,[["A","si",["x"]]]]', '[1,0,0,0,[["A","si",[""]]]]', '[1,0,0,0,[["A","si",0,{}]]]',
    '[1,0,0,0,[["","si"]]]', '[1,0,0,0,0,[[""]]]', '[1,0,0,0,0,["B"]]', '[1,0,0,0,0,[["B",0,0,0,0]]]',
  ];
  for (const text of bad) assert.equal(decodeSwiftFacts(text), undefined, text);
});

test('a key and a written name hold any name, and give it back', () => {
  assert.equal(swiftKey(['Card', 'Found']), 'Card+Found');
  assert.equal(swiftKey([{ extension: swiftWritten(['API', 'V2']) }, 'Req']), 'extension API.V2+Req');
  assert.equal(swiftKey([{ local: 12 }, 'Row']), 'local 12+Row');
  assert.equal(swiftWritten(['B', 'C'], 'M'), 'M::B.C');
  for (const parts of [['a+b', 'c d'], ['local 12'], ['extension X', '+'], [{ extension: swiftWritten(['a.b+c', 'd::e'], 'm n') }, 'x.y'], ['Card', { local: 3 }, 'Row']]) {
    assert.deepEqual(swiftKeySegments(swiftKey(parts)), parts);
  }
  assert.deepEqual(swiftWrittenParts(swiftWritten(['a.b', 'c::d'], 'e:f')), { module: 'e:f', names: ['a.b', 'c::d'] });
  assert.deepEqual(swiftWrittenParts('A.B'), { names: ['A', 'B'] });
});

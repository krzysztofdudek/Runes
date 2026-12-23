// The Swift oracle of the corpus gate (scripts/swift-oracle.mjs): what it takes for a right, a wrong and an unjudged edge, what the list of excused edges lets through, and that a run that cannot ask the compiler does not pass. The compiler itself never runs here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scripts = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
const { SWIFT_EXCUSED, excuseSwift, judgeSwift, readSwiftIndex, swiftOracle } = await import(pathToFileURL(join(scripts, 'swift-oracle.mjs')).href);

/** `path, line, roles, kind, USR, name`: 2 is a definition, 4 a reference, 256 implicit; 6 is a struct, 9 an extension, 18 a static method. */
const DUMP = [
  ['Order.swift', 1, 2, 6, 's:Order', 'Order'],
  ['More.swift', 1, 2, 9, 's:Order', 'Order'],
  ['More.swift', 2, 2, 18, 's:make', 'make()'],
  ['Use.swift', 1, 4, 6, 's:Order', 'Order'],
  ['Use.swift', 2, 4, 18, 's:make', 'make()'],
  ['Use.swift', 3, 4, 6, 's:String', 'String'],
  ['Other.swift', 7, 4 | 256, 6, 's:Order', 'Order'],
];

const use = (from, line, resolved, callForm = 'swift-type', specifier = 'Order') => ({ language: 'swift', from, line, resolved, candidates: [{ callForm, specifier }] });

test('an edge is right when the line refers to something that file declares, wrong when it does not, and unjudged on a line the index holds nothing of', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runes-swift-oracle-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dump = join(dir, 'index.tsv');
  writeFileSync(dump, DUMP.map((l) => `${l.join('\t')}\n`).join(''));
  const judged = judgeSwift(await readSwiftIndex(dump), [
    use('Use.swift', 1, 'Order.swift'),
    use('Use.swift', 1, 'Order.swift'),
    use('Use.swift', 2, 'More.swift', 'swift-value', 'Order.make'),
    use('Use.swift', 1, 'More.swift'),
    use('Use.swift', 3, 'Order.swift', 'swift-type', 'M::String'),
    use('Use.swift', 9, 'Order.swift'),
    use('Use.swift', 1, 'Order.swift', 'swift-module', 'App'),
    use('Use.swift', 1, 'Use.swift'),
    use('Use.swift', 1, undefined),
  ]);
  assert.equal(judged.right, 3);
  // An extension declares no type: the file with `extension Order` is not where `Order` stands.
  assert.deepEqual(judged.wrong.map((w) => [w.line, w.to, w.name]), [[1, 'More.swift', 'Order'], [3, 'Order.swift', 'String']]);
  assert.deepEqual(judged.byForm.get('swift-type'), { right: 2, wrong: 2, unjudged: 1 });
  // An implicit reference writes no name of a type, so it makes no pair.
  assert.deepEqual([judged.pairs, judged.ofPairs], [1, 1]);
});

test('an edge to a file the line names for another reason is wrong, where the index says who declares the name', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runes-swift-oracle-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dump = join(dir, 'index.tsv');
  const line = [['Use.swift', 1, 4, 6, 's:Order', 'Order'], ['Use.swift', 1, 4, 18, 's:make', 'make()'], ['Use.swift', 1, 4, 16, 's:shared', 'getter:shared'], ['Use.swift', 1, 4, 17, 's:init', 'init(name:)'], ['Use.swift', 1, 4, 16, 's:hash', 'hash'], ['Shared.swift', 1, 2, 16, 's:shared', 'getter:shared'], ['More.swift', 3, 2, 17, 's:init', 'init(name:)']];
  writeFileSync(dump, [...DUMP.slice(0, 3), ...line].map((l) => `${l.join('\t')}\n`).join(''));
  const judged = judgeSwift(await readSwiftIndex(dump), [
    use('Use.swift', 1, 'Order.swift', 'swift-value', 'Order.make'),
    use('Use.swift', 1, 'Order.swift', 'swift-value', 'Order.shared'),
    use('Use.swift', 1, 'Shared.swift', 'swift-value', 'Order.shared'),
    // No file of the package declares these four, or an initializer does: they are the type's own.
    use('Use.swift', 1, 'Order.swift', 'swift-value', 'Order.self'),
    use('Use.swift', 1, 'Order.swift', 'swift-value', 'Order.allCases'),
    use('Use.swift', 1, 'Order.swift', 'swift-value', 'Order.init'),
    use('Use.swift', 1, 'Order.swift', 'swift-value', 'Order.hash'),
  ]);
  assert.deepEqual(judged.wrong.map((w) => [w.specifier, w.to]), [['Order.make', 'Order.swift'], ['Order.shared', 'Order.swift']]);
  assert.equal(judged.right, 5);
});

test('a wrong edge the list names passes, in exactly the number it names', () => {
  const wrong = [{ from: 'A.swift', line: 1, to: 'W.swift', specifier: 'sockaddr', name: 'sockaddr' }, { from: 'B.swift', line: 2, to: 'X.swift', specifier: 'Row', name: 'Row' }];
  const entry = (count) => [{ repository: 'r', name: 'sockaddr', to: 'W.swift', count, reason: 'why' }];
  const one = excuseSwift('r', wrong, entry(1));
  assert.deepEqual([one.excused, one.findings.map((f) => [f.kind, f.from, f.subject])], [1, [['false-edge', 'B.swift', 'Row']]]);
  assert.deepEqual(excuseSwift('r', wrong, entry(2)).findings.map((f) => f.kind), ['false-edge', 'mismatch']);
  assert.deepEqual(excuseSwift('other', wrong, entry(1)).findings.length, 2);
  assert.deepEqual(excuseSwift('r', [{ ...wrong[0], to: 'Y.swift' }], entry(1)).findings.map((f) => f.kind), ['false-edge', 'mismatch']);
  for (const e of SWIFT_EXCUSED) assert.ok(e.repository && e.name && e.to && e.count > 0 && e.reason, JSON.stringify(e));
});

test('where the compiler cannot be asked, the oracle says so and the run does not pass', { skip: process.platform === 'win32' && 'the stand-in for docker is a shell script' }, (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runes-swift-corpus-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, GIT_AUTHOR_NAME: 'Runes Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Runes Test', GIT_COMMITTER_EMAIL: 'test@example.invalid', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, 'gitconfig'), PATH: `${join(dir, 'bin')}${delimiter}${process.env.PATH}` };
  writeFileSync(join(dir, 'gitconfig'), '');
  mkdirSync(join(dir, 'bin'));
  writeFileSync(join(dir, 'bin', 'docker'), '#!/bin/sh\necho "no daemon" >&2\nexit 1\n');
  chmodSync(join(dir, 'bin', 'docker'), 0o755);
  const source = join(dir, 'source');
  mkdirSync(join(source, 'Sources', 'App'), { recursive: true });
  writeFileSync(join(source, 'Package.swift'), '// swift-tools-version:6.0\nimport PackageDescription\nlet package = Package(name: "p", targets: [.target(name: "App")])\n');
  writeFileSync(join(source, 'Sources', 'App', 'Order.swift'), 'struct Order {}\n');
  writeFileSync(join(source, 'Sources', 'App', 'Use.swift'), 'let a = Order()\n');
  const git = (...args) => execFileSync('git', ['-c', 'commit.gpgsign=false', ...args], { cwd: source, env, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('add', '.');
  git('commit', '-q', '-m', 'fixture');
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ schema: 'runes-corpus/1', repositories: [{ id: 'p', url: pathToFileURL(source).href, commit: git('rev-parse', 'HEAD'), tier: 'routine', swift: {} }] }));
  const run = spawnSync(process.execPath, [join(scripts, 'corpus.mjs'), 'oracles', '--manifest', join(dir, 'manifest.json'), '--explained', join(dir, 'explained.md'), '--cache', join(dir, 'cache')], { env, encoding: 'utf8' });
  assert.match(run.stdout, /SKIPPED, not passed \(1\):\n {2}p swift: docker is not available/);
  assert.equal(run.status, 1, run.stdout + run.stderr);
});

test('an index that says nothing of any edge is no answer', { skip: process.platform === 'win32' && 'the stand-in for docker is a shell script' }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runes-swift-empty-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'bin'));
  mkdirSync(join(dir, 'repo'));
  writeFileSync(join(dir, 'bin', 'docker'), '#!/bin/sh\nfor a in "$@"; do case "$a" in *:/w) : > "${a%:/w}/index.tsv";; esac; done\n');
  chmodSync(join(dir, 'bin', 'docker'), 0o755);
  const before = process.env.PATH;
  process.env.PATH = `${join(dir, 'bin')}${delimiter}${before}`;
  t.after(() => { process.env.PATH = before; });
  const answer = await swiftOracle(join(dir, 'repo'), { id: 'p', swift: {} }, { references: [use('Use.swift', 1, 'Order.swift')] }, [], () => {});
  assert.match(answer.skipped ?? '', /says nothing of any edge/);
});

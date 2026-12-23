import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { plantFaults } from '../scripts/faults-places.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FAULTS = path.join(ROOT, 'scripts', 'faults.mjs');
const ts = createRequire(import.meta.url)('typescript6');
const windows = process.platform === 'win32' ? 'a round runs on Linux and macOS: it ends a process with all the programs it started' : false;

const kept = [];
after(() => { for (const dir of kept) rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); });

const BEFORE = 'export function grade(n: number): string {\n  if (n < 0) throw new Error("negative");\n  return "pass";\n}\n';
const AFTER = `export function grade(n: number): string {
  if (n < 0) throw new Error("negative");
  if (n >= 90) {
    return "best";
  }
  for (;;) {
    n++;
    if (n > 200) break;
  }
  return n > 500 && n < 900 ? "odd" : "pass";
}
export const unused = (a: number): number => (a === 1 ? 2 : 3);
`;
const TESTS = `import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { grade } from '../dist/grade.mjs';
describe('grade', () => {
  test('ninety is best', () => { assert.equal(grade(90), 'best'); });
  test('a low one passes, in a program of its own', () => {
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', \`import { grade } from '\${new URL('../dist/grade.mjs', import.meta.url)}'; console.log(grade(5))\`], { encoding: 'utf8' });
    assert.equal(r.stdout, 'pass\\n');
  });
});
`;

/** A repository with the shape of this one, whose working tree has changed src/grade.mts. */
function repository({ tests = { 'grade.test.mjs': TESTS } } = {}) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'runes-faults-test-')));
  kept.push(dir);
  const root = path.join(dir, 'repo');
  for (const d of ['src', 'dist', 'test', 'node_modules', '.grammars']) mkdirSync(path.join(root, d), { recursive: true });
  mkdirSync(path.join(dir, 'tmp'));
  const write = (file, text) => writeFileSync(path.join(root, file), text);
  write('package.json', '{"type":"module"}');
  write('.gitignore', 'node_modules\n.grammars\n');
  symlinkSync(path.join(ROOT, 'node_modules', 'typescript6'), path.join(root, 'node_modules', 'typescript6'), 'junction');
  write('src/grade.mts', BEFORE);
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  write('src/grade.mts', AFTER);
  write('dist/grade.mjs', ts.transpileModule(AFTER, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } }).outputText);
  for (const [name, text] of Object.entries(tests)) write(`test/${name}`, text);
  const env = { ...process.env, TMPDIR: path.join(dir, 'tmp'), RUNES_FAULTS_LIMIT_MS: '8000' };
  delete env.NODE_TEST_CONTEXT;
  delete env.NODE_V8_COVERAGE;
  const args = (...more) => [FAULTS, '--runes', root, '--base', git('rev-parse', 'HEAD'), '--jobs', '4', ...more];
  const files = () => ['src/grade.mts', 'dist/grade.mjs'].map((f) => readFileSync(path.join(root, f), 'utf8'));
  return { env, args, files, left: () => readdirSync(path.join(dir, 'tmp')), round: (...more) => spawnSync(process.execPath, args(...more), { encoding: 'utf8', env, timeout: 120_000 }) };
}
const faultLines = (text) => text.split('\n').filter((l) => l.startsWith('src/'));

test('the text with every fault in it does what the source does while none is on, and each fault changes what it names', () => {
  const lines = new Set(AFTER.split('\n').map((_, i) => i + 1));
  const { faults, text } = plantFaults(ts, 'src/grade.mts', AFTER, lines);
  const grade = (on, n) => new Function('__fault', '__held', `${text.replaceAll('export ', '')}\nreturn grade(${n});`)((id) => id === on, []);
  for (const n of [0, 5, 89, 90]) assert.equal(grade(-1, n), n >= 90 ? 'best' : 'pass');
  assert.throws(() => grade(-1, -1), /negative/);
  const named = (change, line) => faults.find((f) => f.change === change && f.line === line)?.id ?? assert.fail(`${change} at ${line}: ${JSON.stringify(faults)}`);
  assert.equal(grade(named('always false', 2), -1), 'pass');
  assert.throws(() => grade(named('always true', 2), 5), /negative/);
  assert.equal(grade(named('<= for <', 2), 1), 'pass');
  assert.throws(() => grade(named('<= for <', 2), 0), /negative/);
  assert.equal(grade(named('> for >=', 3), 90), 'pass');
  assert.equal(grade(named('always true', 3), 5), 'best');
  assert.equal(grade(named('without n > 500 &&', 10), 5), 'odd');
  assert.equal(grade(named('without && n < 900', 10), 5), 'pass');
  assert.deepEqual(faults.map((f) => f.id), faults.map((_, i) => i));

  const early = plantFaults(ts, 'src/early.mts', 'function f(a) { if (a) { a = 2; return a; } switch (a) { case 0: return "none"; } return "end"; }', new Set([1]));
  const f = (on, a) => new Function('__fault', '__held', `${early.text.replace("export {};", "")}\nreturn f(${a});`)((id) => id === on, []);
  assert.deepEqual([f(-1, 1), f(-1, 0), f(-1, null)], [2, 'none', 'end']);
  assert.equal(f(early.faults.find((x) => x.change === 'taken out' && x.was === 'return a;').id, 1), 'end');
  assert.equal(f(early.faults.find((x) => x.change === 'a case that never matches').id, 0), 'end');
});

test('only what the change touched is broken, and the parts of a round hold every fault once', { skip: windows }, () => {
  const { round } = repository();
  const all = round('--list');
  assert.equal(all.status, 0, all.stderr);
  assert.ok(faultLines(all.stdout).every((l) => !l.startsWith('src/grade.mts:2 ')), 'the line that stood there before is left alone');
  const parts = ['1/3', '2/3', '3/3'].flatMap((k) => faultLines(round('--list', '--part', k).stdout));
  assert.ok(faultLines(all.stdout).length > 10, all.stdout);
  assert.deepEqual(parts.sort(), faultLines(all.stdout).sort());
});

test('a round names each fault no test notices, catches one that never ends and one only a started program meets, and writes neither src nor dist', { skip: windows }, () => {
  const { round, files, left } = repository({ tests: { 'grade.test.mjs': TESTS, 'red.test.mjs': "import { test } from 'node:test'; test('red, and far from the change', () => { throw new Error('red'); });" } });
  const before = files();
  const r = round();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(files(), before);
  assert.deepEqual(left(), [], 'nothing is left behind');
  assert.match(r.stdout, /left out, since it reaches none of them: test\/red\.test\.mjs/);
  const [unnoticed, overLimit] = r.stdout.split('Caught by the limit of time or memory alone:');
  assert.deepEqual(faultLines(overLimit).map((l) => l.split('  |  ')[0]), ['src/grade.mts:8  always false'], r.stdout);
  const survived = faultLines(unnoticed).map((l) => l.split('  |  ')[0]);
  const has = (l) => survived.includes(l);
  assert.ok(has('src/grade.mts:8  >= for >'), r.stdout);
  assert.ok(has('src/grade.mts:10  without && n < 900'), r.stdout);
  assert.ok(faultLines(unnoticed).some((l) => l.startsWith('src/grade.mts:12  always true') && l.endsWith('(no test gets there)')), r.stdout);
  const planted = plantFaults(ts, 'src/grade.mts', before[0], new Set(before[0].split('\n').map((_, i) => i + 1))).faults.map((f) => `${f.file}:${f.line}  ${f.change}`);
  for (const caught of ['src/grade.mts:3  > for >=', 'src/grade.mts:3  always true', 'src/grade.mts:8  always false', 'src/grade.mts:10  without n > 500 &&']) {
    assert.ok(planted.includes(caught), caught);
    assert.ok(!has(caught), `${caught} is caught\n${r.stdout}`);
  }
  assert.match(r.stdout, /^\d+ faults, \d+ caught \(\d+ over the limit of time or memory\), \d+ survived, \d+ s$/m);
  assert.equal(round('--strict').status, 1, 'survivors turn the run red only when asked');
});

test('a test that is red with no fault on and reaches the change ends the round: it says nothing', { skip: windows }, () => {
  const { round, left } = repository({ tests: { 'grade.test.mjs': TESTS.replace("'best'", "'worst'") } });
  const r = round();
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /red with no fault planted.*grade\.test\.mjs/);
  assert.deepEqual(left(), []);
});

test('a round that is stopped leaves the files as they were, nothing in the temporary folder and no process', { skip: windows }, async () => {
  const { args, env, files, left } = repository({ tests: { 'grade.test.mjs': "import { test } from 'node:test'; import { writeFileSync } from 'node:fs'; import '../dist/grade.mjs'; test('never ends', async () => { writeFileSync(process.env.STARTED, String(process.pid)); await new Promise(() => { setInterval(() => {}, 1000); }); });" } });
  const before = files();
  const started = `${env.TMPDIR}-started`;
  // A named pipe: reading it waits until the test has begun.
  assert.equal(spawnSync('mkfifo', [started]).status, 0);
  const child = spawn(process.execPath, args(), { env: { ...env, STARTED: started }, stdio: 'ignore' });
  const reader = spawn('cat', [started], { stdio: ['ignore', 'pipe', 'ignore'] });
  const [pid] = await once(reader.stdout, 'data');
  child.kill('SIGTERM');
  const [code] = await once(child, 'exit');
  assert.equal(code, 130);
  assert.deepEqual(files(), before);
  assert.deepEqual(left(), []);
  // The host was sent SIGKILL before the round ended; a dead one may wait a moment to be reaped.
  const state = () => (existsSync('/proc/self/stat') ? (existsSync(`/proc/${pid}/stat`) ? readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1][0] : 'gone') : spawnSync('ps', ['-o', 'state=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim()[0] ?? 'gone');
  assert.ok(['gone', 'Z', 'X'].includes(state()), state());
});

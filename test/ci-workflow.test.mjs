import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PINNED_RUST } from './helpers/rust-fixtures.mjs';
import { CHECKS } from '../scripts/github.mjs';
import { longestFirst, partOf } from '../scripts/test-order.mjs';

const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** The text of one top-level job of the workflow: from its `  name:` line to the next job. */
function job(name) {
  const lines = workflow.split('\n');
  const start = lines.indexOf(`  ${name}:`);
  assert.ok(start >= 0, `the workflow has no job ${name}`);
  const end = lines.findIndex((line, i) => i > start && /^ {2}[\w-]+:$/.test(line));
  return lines.slice(start, end < 0 ? undefined : end).join('\n').replace(/^ {6}- \*([\w-]+)$/gm, (_, step) => `      - ${SHARED.get(step).trim()}`).replace(/^ {6}- &[\w-]+\n {8}/gm, '      - ');
}

const PLATFORMS = [
  ['test', 'ubuntu-latest', 22],
  ['test-coverage', 'ubuntu-latest', 24],
  ['test-windows', 'windows-latest'],
  ['test-macos', 'macos-latest'],
];
// A step written once and named again by the other jobs that need it.
const SHARED = new Map([...workflow.matchAll(/^ {6}- &([\w-]+)\n((?: {8}.*\n)+)/gm)].map((m) => [m[1], m[2]]));

for (const [name, runner, node] of PLATFORMS) {
  test(`the ${name} job runs the suite on ${runner}, on Node ${node ?? '22 and 24'}, without stopping the others at the first failure`, () => {
    const text = job(name);
    assert.match(text, new RegExp(`^ {4}runs-on: ${runner}$`, 'm'));
    assert.match(text, /^ {6}fail-fast: false$/m);
    assert.match(text, node === undefined ? /^ {8}node: \[22, 24\]$/m : new RegExp(`^ {10}node-version: ${node}$`, 'm'));
  });
}

test('every job that runs the suite installs the pinned Rust toolchain before it, for the Rust case build test', () => {
  for (const [name] of PLATFORMS) {
    const text = job(name);
    const install = text.indexOf(`run: rustup toolchain install ${PINNED_RUST} --profile minimal --no-self-update && echo "RUSTUP_TOOLCHAIN=${PINNED_RUST}" >> "$GITHUB_ENV"`);
    assert.ok(install >= 0, `the ${name} job does not install Rust ${PINNED_RUST}`);
    assert.match(text.slice(text.lastIndexOf('- name:', install)), /^- name: [^\n]*\n {8}shell: bash\n/);
    const suite = Math.min(...['run: npm test', 'run: npm run coverage'].map((run) => text.indexOf(run)).filter((at) => at >= 0));
    assert.ok(install < suite, `the ${name} job installs Rust after the suite starts`);
  }
});

test('the Windows job runs the suite in three shards, and every job that is not Linux reads the grammars the grammars job built', () => {
  const windows = job('test-windows');
  assert.match(windows, /^ {8}shard: \[1, 2, 3\]$/m);
  assert.match(windows, /^ {8}run: npm test -- --test-shard=\$\{\{ matrix\.shard \}\}\/3$/m);
  for (const text of [windows, job('test-macos')]) {
    assert.match(text, /^ {4}needs: grammars$/m);
    assert.match(text, /^ {6}RUNES_GRAMMAR_OFFLINE: '1'$/m);
    assert.match(text, /^ {10}name: grammar-cache$/m);
    assert.match(text, /^ {8}run: npm run check:dist$/m);
  }
});

test('the shards of the Windows job, started as the workflow starts them, run every test file once and no file twice', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'runes-shards-'));
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const runner = pkg.scripts.test.split(' && ').at(-1);
    assert.match(runner, /^node scripts\/test\.mjs$/, 'npm appends the options of `npm test --` to the last command, so it must be the one that hands them to node ahead of the pattern');
    const flag = /npm test -- (--test-shard=.+)$/m.exec(job('test-windows'))[1];
    assert.equal(flag, '--test-shard=${{ matrix.shard }}/3');
    const names = Array.from({ length: 11 }, (_, i) => `file-${String(i).padStart(2, '0')}`);
    mkdirSync(path.join(dir, 'test', 'nested'), { recursive: true });
    names.forEach((name, i) => writeFileSync(path.join(dir, 'test', i % 2 === 0 ? '' : 'nested', `${name}.test.mjs`), `import test from 'node:test'; test('ran ${name}', () => {});`));
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const run = (...options) => {
      const r = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/test.mjs', import.meta.url)), ...options], { cwd: dir, encoding: 'utf8', timeout: 600_000, env });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      return [...r.stdout.matchAll(/^(?:ok \d+ -|✔) ran (file-\d+)/gm)].map((m) => m[1]);
    };
    const full = run();
    assert.deepEqual([...full].sort(), names, 'the unsharded run has every file');
    const shards = [1, 2, 3].map((k) => run(flag.replace('${{ matrix.shard }}', String(k))));
    assert.ok(shards.every((files) => files.length >= 3 && files.length < names.length), JSON.stringify(shards));
    assert.deepEqual(shards.flat().sort(), [...full].sort(), 'together the shards run the full run\'s files, each once');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('without options the suite runs every file it finds, one that fails turns the run red, and the five longest are named at the end', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'runes-order-'));
  try {
    const names = Array.from({ length: 7 }, (_, i) => `file-${i}`);
    mkdirSync(path.join(dir, 'test', 'nested'), { recursive: true });
    const file = (i) => path.join(dir, 'test', i % 2 === 0 ? '' : 'nested', `${names[i]}.test.mjs`);
    const write = (i, body) => writeFileSync(file(i), `import test from 'node:test'; test('ran ${names[i]}', () => {${body}});`);
    names.forEach((_, i) => write(i, ''));
    mkdirSync(path.join(dir, 'test', 'helpers'));
    writeFileSync(path.join(dir, 'test', 'helpers', 'declare.mjs'), "import test from 'node:test'; export const declare = (name) => test(name, () => {});");
    writeFileSync(file(6), "import { declare } from './helpers/declare.mjs'; declare('ran file-6');");
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const run = (...options) => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/test.mjs', import.meta.url)), ...options], { cwd: dir, encoding: 'utf8', timeout: 600_000, env });
    const green = run();
    assert.equal(green.status, 0, green.stdout + green.stderr);
    for (const name of names) assert.match(green.stdout, new RegExp(`ran ${name}`));
    assert.equal(green.stdout.split('The five longest files:\n')[1].trim().split('\n').length, 5, green.stdout);
    const times = JSON.parse(readFileSync(path.join(dir, 'node_modules', '.cache', 'runes', 'test-times.json'), 'utf8'));
    assert.deepEqual(Object.keys(times).sort(), names.map((_, i) => path.relative(dir, file(i)).split(path.sep).join('/')).sort(), 'the times are of the test files, not of a helper that declares their tests');
    // A file added after a run has left its times runs too.
    writeFileSync(path.join(dir, 'test', 'later.test.mjs'), "import test from 'node:test'; test('ran later', () => {});");
    write(3, 'throw new Error()');
    const red = run();
    assert.equal(red.status, 1, red.stdout + red.stderr);
    assert.match(red.stdout, /ran later/);
    assert.equal(run('--test-reporter=dot').status, 1, 'with options too');
    write(3, '');
    for (const [body, what] of [
      ['process.exit(3);', 'a file that dies'],
      ["process.kill(process.pid, 'SIGKILL');", 'a file killed by a signal'],
      ["throw new Error('load');", 'a file that throws while loading'],
      ['export {};', 'a file with no test in it'],
      ["import { describe } from 'node:test'; describe('nothing', () => {});", 'a file of empty suites'],
    ]) {
      writeFileSync(file(4), body);
      assert.equal(run().status, 1, `${what} turns the run red`);
    }
    write(4, '');
    writeFileSync(path.join(dir, 'node_modules', '.cache', 'runes', 'test-times.json'), 'null');
    const damaged = run();
    assert.equal(damaged.status, 0, `damaged times change the order alone\n${damaged.stdout}${damaged.stderr}`);
    writeFileSync(file(4), "import test from 'node:test'; test('never ends', () => new Promise(() => setInterval(() => {}, 100)));");
    env.RUNES_TEST_HUNG_MS = '10000';
    const hung = run();
    assert.equal(hung.status, 1, 'a file that never ends turns the run red');
    assert.match(hung.stderr, /did not end\. Unfinished: .*test\/file-4\.test\.mjs/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the suite starts a file without a recorded time first, then the longest, and with no times the deeper files', () => {
  const files = ['test/a.test.mjs', 'test/b.test.mjs', 'test/c.test.mjs', 'test/x/y.test.mjs'];
  assert.deepEqual(longestFirst(files, { 'test/a.test.mjs': 5, 'test/b.test.mjs': 900, 'test/x/y.test.mjs': 50 }), ['test/c.test.mjs', 'test/b.test.mjs', 'test/x/y.test.mjs', 'test/a.test.mjs']);
  assert.deepEqual(longestFirst(files, {}), ['test/x/y.test.mjs', 'test/c.test.mjs', 'test/b.test.mjs', 'test/a.test.mjs']);
});

test('a part of the suite holds the same files whatever times are recorded, and the parts hold each file once', () => {
  const files = Array.from({ length: 23 }, (_, i) => `test/${i % 3 === 0 ? 'deep/' : ''}f${i}.test.mjs`);
  for (const n of [1, 2, 3, 30]) {
    const parts = Array.from({ length: n }, (_, i) => partOf(files, i + 1, n));
    assert.deepEqual(parts.flat().sort(), [...files].sort());
    assert.deepEqual(parts, Array.from({ length: n }, (_, i) => partOf([...files].reverse(), i + 1, n)), 'the order they are found in changes nothing');
  }
});

test('on Linux the suite runs in two parts on each Node, under coverage on Node 24, and the coverage job holds both parts to the thresholds', () => {
  for (const [name, run] of [['test', 'npm test -- --test-shard=${{ matrix.shard }}/2'], ['test-coverage', 'npm run coverage:part -- ${{ matrix.shard }}/2 "$RUNNER_TEMP/coverage"']]) {
    const text = job(name);
    assert.match(text, /^ {8}shard: \[1, 2\]$/m);
    assert.ok(text.includes(`\n        run: ${run}\n`), name);
    assert.match(text, /^ {8}run: npm run check:dist$/m);
  }
  assert.match(job('coverage'), /^ {4}needs: test-coverage$/m);
  assert.match(job('coverage'), /^ {8}run: node scripts\/coverage\.mjs whole "\$RUNNER_TEMP\/coverage\/coverage-1" "\$RUNNER_TEMP\/coverage\/coverage-2"$/m);
});

test('the grammars job builds every pin as the package ships them, so the offline jobs can pack the package', () => {
  const text = job('grammars');
  const all = text.indexOf('run: npm run grammars:package');
  assert.ok(all >= 0, 'the grammars job does not build every pin');
  assert.ok(all < text.indexOf('uses: actions/upload-artifact@'), 'the grammars job uploads the cache before every pin is in it');
});

test('the release builds and verifies every pinned grammar and checks the packed list before it publishes', () => {
  const release = readFileSync(new URL('../.github/workflows/release.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const publish = release.slice(release.indexOf('\n  publish:\n'));
  const at = (needle) => {
    const i = publish.indexOf(needle);
    assert.ok(i >= 0, `the publish job has no ${needle}`);
    return i;
  };
  const install = at('- run: npm ci');
  const artifact = at('          name: grammar-cache\n          path: ${{ runner.temp }}/grammar-cache\n');
  const build = at('        env:\n          RUNES_GRAMMAR_CACHE: ${{ runner.temp }}/grammar-cache\n          RUNES_GRAMMAR_OFFLINE: \'1\'\n        run: npm run grammars:package\n');
  const check = at('npm pack --dry-run --json');
  const publishing = at('run: npm publish ');
  assert.ok(install < artifact && artifact < build && build < check && check < publishing, 'install, take this run\'s grammar artifact, build the grammars offline from it, check the pack, then publish');
  assert.doesNotMatch(publish, /actions\/cache/, 'the job that holds id-token: write restores no cache');
  assert.match(publish.slice(publish.lastIndexOf('- ', artifact), artifact), /uses: actions\/download-artifact@/);
});

test('a push and a pull request run on Linux alone: every job that is not Linux, and the grammars job that feeds them, needs all_systems', () => {
  const jobs = [...workflow.slice(workflow.indexOf('\njobs:\n')).matchAll(/^ {2}([\w-]+):$/gm)].map((m) => m[1]);
  const gated = jobs.filter((name) => /^ {4}if: inputs\.all_systems$/m.test(job(name)));
  assert.deepEqual(gated.sort(), ['grammars', 'test-macos', 'test-windows']);
  for (const name of jobs.filter((n) => !gated.includes(n))) assert.match(job(name), /^ {4}runs-on: ubuntu-latest$/m, `the ${name} job runs on every push, so on Linux`);
});

test('all_systems is off unless the release workflow or a run by hand asks for it', () => {
  const triggers = workflow.slice(workflow.indexOf('\non:\n'), workflow.indexOf('\npermissions:'));
  for (const trigger of ['workflow_call', 'workflow_dispatch']) {
    const block = triggers.slice(triggers.indexOf(`\n  ${trigger}:\n`) + 1).split(/\n {2}(?=\w)/)[0];
    assert.match(block, /^ {6}all_systems:\n {8}description: [^\n]+\n {8}type: boolean\n {8}default: false$/m, trigger);
  }
});

test('a release waits for Linux, Windows and macOS', () => {
  const release = readFileSync(new URL('../.github/workflows/release.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(release, /^ {2}verify:\n {4}uses: \.\/\.github\/workflows\/ci\.yml\n {4}with:\n {6}all_systems: true$/m);
  assert.match(release, /^ {2}publish:\n {4}needs: verify$/m);
});

const jobs = [...workflow.slice(workflow.indexOf('\njobs:\n')).matchAll(/^ {2}([\w-]+):$/gm)].map((m) => m[1]);
const LINUX = jobs.filter((name) => !/^ {4}if: inputs\.all_systems$/m.test(job(name)));

test('only a push of a branch asks whether its commit is green already, and a tag runs everything', () => {
  assert.match(job('known'), /^ {4}if: github\.event_name == 'push' && github\.ref_type == 'branch'$/m);
  for (const name of ['test', 'test-coverage', 'law', 'corpus']) {
    assert.match(job(name), /^ {4}needs: known$/m);
    // With no answer (a tag, a pull request, a run by hand, a question that failed) the job runs.
    assert.match(job(name), /^ {4}if: \$\{\{ !cancelled\(\) && needs\.known\.outputs\.green != 'yes' && /m, name);
  }
});

test('the jobs a commit counts as checked by are those the workflow and npm run github name alike', () => {
  const asked = /^ {10}JOBS: (.*)\$\{\{ .* && ' \| (.*)' \|\| '' \}\}$/m.exec(job('known'));
  assert.deepEqual([...asked[1].split(' | '), asked[2]].sort(), [...CHECKS].sort());
  const names = (name) => /^ {4}name: (.*)$/m.exec(job(name))[1];
  const named = [...['test', 'test-coverage'].flatMap((name) => JSON.parse(/^ {8}shard: (.*)$/m.exec(job(name))[1]).map((shard) => names(name).replace('${{ matrix.shard }}', shard))), 'coverage', 'law', names('corpus').replace("${{ inputs.tier || 'routine' }}", 'routine')];
  assert.deepEqual(named.sort(), [...CHECKS].sort());
});

test('at most eight jobs of ordinary runs are at work at once: each job on Linux stands in a queue that keeps every one waiting', () => {
  const queues = new Set();
  for (const name of LINUX) {
    const [, group, queue] = /^ {4}concurrency:\n {6}group: (.*)\n {6}queue: (.*)$/m.exec(job(name)) ?? assert.fail(`the ${name} job stands in no queue`);
    assert.equal(queue, 'max', name);
    const plain = group.replace("${{ (github.ref_type == 'tag' || inputs.all_systems) && github.run_id || 'all' }}", 'all');
    for (const slot of [1, 2]) queues.add(plain.replace(/\$\{\{ matrix\.(?:shard|slot == 2 && 2 \|\| 1) \}\}/, slot));
  }
  // The slot comes in from outside, and a queue of any other name would be a ninth.
  assert.match(job('work'), /^ {6}group: runes-.*-work-\$\{\{ matrix\.slot == 2 && 2 \|\| 1 \}\}$/m);
  assert.ok([...queues].every((q) => /^runes-all-[\w-]+$/.test(q)), [...queues].join(', '));
  assert.equal(queues.size, 8, [...queues].join(', '));
});

test('a newer run ends an older one of its branch, never one of a tag, of main or of all systems', () => {
  const block = /^concurrency:\n {2}group: (.*)\n {2}cancel-in-progress: (.*)$/m.exec(workflow);
  const waitedFor = "(github.ref_type == 'tag' || github.ref == 'refs/heads/main' || inputs.all_systems)";
  assert.equal(block[2], `\${{ !${waitedFor} }}`);
  assert.ok(block[1].startsWith(`ci-\${{ ${waitedFor} && github.run_id || `), 'such a run is alone in its group');
});

test('a command handed over by hand fills no cache of clones the corpus gate reads', () => {
  assert.doesNotMatch(job('work').slice(job('work').indexOf('runes-corpus\n    steps:')), /uses: actions\/cache@\S+\n(?: {8}if: .*\n)? {8}with:\n {10}path: \S.*runes-corpus$/m);
  assert.match(job('work'), /uses: actions\/cache\/restore@/);
});

test('the workflow may only read, is given no secret and uses the actions it is known to use', () => {
  assert.deepEqual([...workflow.matchAll(/^ *permissions:.*\n((?: +[\w-]+: \w+\n)*)/gm)].map((m) => m[1].trim()), ['contents: read']);
  assert.doesNotMatch(workflow, /\bsecrets\b/);
  const owners = new Set([...workflow.matchAll(/uses: ([^\s@]+)@/g)].map((m) => m[1]));
  assert.deepEqual([...owners].sort(), ['cache', 'cache/restore', 'checkout', 'download-artifact', 'setup-dotnet', 'setup-go', 'setup-node', 'setup-python', 'upload-artifact'].map((a) => `actions/${a}`));
  // A command handed over by hand is never pasted into a script of the workflow.
  assert.doesNotMatch(workflow.replace(/^ +(?:RUN|JOBS): .*$/gm, ''), /run: .*\$\{\{ (?:matrix\.run|inputs\.)/);
});

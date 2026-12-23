import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { asWork, CHECKS, KINDS, plain, skipsIn } from '../scripts/github.mjs';
import { namesFile, privateIn, readNames } from '../scripts/private-lines.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const windows = process.platform === 'win32' ? 'the stand-in for gh is a script with a #! line' : false;
const kept = [];
after(() => { for (const dir of kept) rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); });

// Written in pieces, because the check these tests are about reads this file too.
const TOKEN = `ghp_${'a1B2'.repeat(9)}`;
const HOME_PATH = ['', 'home', 'jkowalski', 'work', 'notes.md'].join('/');

/** Plays GitHub from a file: what it is asked goes into asked.txt, one JSON list on a line. */
const GH = `#!${process.execPath}
const fs = require('fs'); const path = require('path');
const dir = path.dirname(__dirname);
const args = process.argv.slice(2);
fs.appendFileSync(path.join(dir, 'asked.txt'), JSON.stringify(args) + '\\n');
const s = JSON.parse(fs.readFileSync(path.join(dir, 'github.json'), 'utf8'));
const say = (v) => { process.stdout.write(typeof v === 'string' ? v : JSON.stringify(v)); process.exit(0); };
const fail = (t) => { process.stderr.write(t); process.exit(1); };
if (args[0] === 'auth') process.exit(s.signedOut ? 1 : 0);
if (args[0] === 'repo') say('o/r\\n');
if (args[0] === 'workflow') say('https://github.com/o/r/actions/runs/7\\n');
if (args[0] === 'run') {
  const to = args[args.indexOf('--dir') + 1];
  for (const [name, text] of Object.entries(s.artifacts ?? {})) { fs.mkdirSync(path.dirname(path.join(to, name)), { recursive: true }); fs.writeFileSync(path.join(to, name), text); }
  process.exit(0);
}
const asked = args.at(-1);
if (asked.endsWith('/logs')) {
  if (s.oldGh && args.includes('--allow-escape-sequences')) fail('unknown flag');
  if (!s.oldGh && !args.includes('--allow-escape-sequences')) fail('the response contains terminal escape sequences');
  say(s.logs[/jobs\\/(\\d+)/.exec(asked)[1]]);
}
if (asked.includes('/workflows/')) say({ workflow_runs: s.runs ?? [] });
const id = /runs\\/(\\d+)/.exec(asked)[1];
if (asked.includes('/jobs?')) say({ jobs: s.jobs[id] });
const head = require('child_process').execFileSync('git', ['--git-dir', path.join(dir, 'origin'), 'for-each-ref', '--format=%(objectname)', 'refs/heads/' + s.branch], { encoding: 'utf8' }).trim();
say({ id: Number(id), head_sha: head, status: 'completed', conclusion: 'success', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:02:00Z', html_url: 'https://github.com/o/r/actions/runs/' + id, ...s.run });
`;
const job = (id, name, conclusion = 'success') => ({ id, name, conclusion, created_at: '2026-01-01T00:00:00Z', started_at: '2026-01-01T00:00:10Z', completed_at: '2026-01-01T00:01:10Z' });
const checked = (conclusion) => CHECKS.map((name, i) => job(i + 1, name, conclusion));
const logs = Object.fromEntries(CHECKS.map((_, i) => [i + 1, '2026-01-01T00:00:00.0000000Z \u001B[32mℹ tests 3\u001B[39m\n']));

/** A checkout with the commands of this one, a branch, an origin beside it and a stand-in for gh. */
function checkout({ github = {}, names = '# the owner\'s\nAcmeCorp\nzed\n', branch = 'fix/one' } = {}) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'runes-github-test-')));
  kept.push(dir);
  const root = path.join(dir, 'repo');
  for (const d of ['repo/scripts', 'bin', 'tmp']) mkdirSync(path.join(dir, d), { recursive: true });
  for (const f of ['github.mjs', 'private-lines.mjs', 'check-change.sh']) copyFileSync(path.join(ROOT, 'scripts', f), path.join(root, 'scripts', f));
  writeFileSync(path.join(dir, 'bin', 'gh'), GH);
  chmodSync(path.join(dir, 'bin', 'gh'), 0o755);
  writeFileSync(path.join(dir, 'github.json'), JSON.stringify({ branch, jobs: { 7: checked('success') }, logs, ...github }));
  if (names !== undefined && names !== null) writeFileSync(path.join(dir, 'names'), names);
  const env = { ...process.env, PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}`, RUNES_PRIVATE_NAMES: path.join(dir, 'names'), RUNES_POLL_MS: '1', TMPDIR: path.join(dir, 'tmp'), GIT_CONFIG_GLOBAL: path.join(dir, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\nname = t\nemail = t@example.com\n[init]\ndefaultBranch = main\n');
  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', env });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const commit = (file, text, message = 'a change') => {
    writeFileSync(path.join(root, file), text);
    git('add', '-A');
    git('commit', '-q', '-m', message);
  };
  git('init', '-q');
  git('init', '-q', '--bare', path.join(dir, 'origin'));
  git('remote', 'add', 'origin', path.join(dir, 'origin'));
  commit('a.txt', `${HOME_PATH}\n`, 'what main holds is public already');
  git('push', '-q', 'origin', 'main');
  git('checkout', '-q', '-b', branch);
  commit('b.txt', 'a line\n');
  const run = (...args) => {
    const r = spawnSync('bash', ['scripts/check-change.sh', ...args], { cwd: root, encoding: 'utf8', env, timeout: 60_000 });
    return { status: r.status, out: r.stdout + r.stderr };
  };
  const command = (...args) => {
    const r = spawnSync(process.execPath, ['scripts/github.mjs', ...args], { cwd: root, encoding: 'utf8', env, timeout: 60_000 });
    return { status: r.status, out: r.stdout + r.stderr };
  };
  const asked = () => (existsSync(path.join(dir, 'asked.txt')) ? readFileSync(path.join(dir, 'asked.txt'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
  const there = () => git('ls-remote', 'origin', `refs/heads/${branch}`).split('\t')[0];
  return { dir, root, env, git, commit, run, command, there, started: () => asked().filter((a) => a[0] === 'workflow') };
}

test('a finished change that is pushed is checked by one run, and it ends with one result and the skipped tests named', { skip: windows }, () => {
  const c = checkout({ github: { logs: { ...logs, 1: '2026-01-01T00:00:00.0000000Z ok 4 - needs zsh # SKIP no zsh here\n' } } });
  c.git('push', '-q', 'origin', 'HEAD');
  const r = c.run();
  assert.equal(r.status, 0, r.out);
  assert.equal(c.started().length, 1);
  assert.ok(c.started()[0].includes('checks=true') && c.started()[0].includes('work='), JSON.stringify(c.started()));
  for (const name of CHECKS) assert.ok(r.out.includes(`== ${name}: green, waited 10 s, ran 60 s`), r.out);
  assert.match(r.out, /skipped: needs zsh: no zsh here/);
  assert.match(r.out, /All green: .*runs\/7, 120 s from start to end/);
});

test('a red job makes the result red and shows what is red in it, also through a gh that knows no word for colours', { skip: windows }, () => {
  const jobs = checked('success');
  jobs[2] = job(3, jobs[2].name, 'failure');
  const c = checkout({ github: { oldGh: true, run: { conclusion: 'failure' }, jobs: { 7: jobs }, logs: { ...logs, 3: '2026-01-01T00:00:00.0000000Z \u001B[31m✖ adds two numbers\u001B[39m\n' } } });
  const r = c.run('--push');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, new RegExp(`== ${jobs[2].name.replace(/[()]/g, '\\$&')}: RED, failure`));
  assert.match(r.out, /✖ adds two numbers/);
  assert.match(r.out, /^RED: /m);
});

test('a commit a run has checked with the same jobs, or is at, is not checked again; a run without one of them, a red one and one of a pull request do not count', { skip: windows }, () => {
  const run = (id, more = {}) => ({ id, event: 'push', status: 'completed', conclusion: 'success', ...more });
  for (const known of [run(5), run(5, { status: 'in_progress', conclusion: null })]) {
    const c = checkout({ github: { runs: [known], jobs: { 5: checked('success'), 7: checked('success') } } });
    const r = c.run('--push');
    assert.equal(r.status, 0, r.out);
    assert.equal(c.started().length, 0, r.out);
    assert.match(r.out, /runs\/5,/);
  }
  // GitHub lists a job only once the jobs it waits for have ended.
  const early = checkout({ github: { runs: [run(5, { status: 'in_progress', conclusion: null })], jobs: { 5: checked(null).filter((j) => j.name !== 'coverage'), 7: checked('success') } } });
  assert.equal(early.run('--push').status, 0);
  assert.equal(early.started().length, 0, 'a run that has not come to its last job is not ended by a second one');
  const lacking = checked('success').slice(1);
  const c = checkout({ github: { runs: [run(5), run(6, { event: 'pull_request' }), run(4, { conclusion: 'failure' }), run(3)], jobs: { 3: [...lacking, job(9, CHECKS[0], 'skipped')], 4: checked('success'), 5: lacking, 6: checked('success'), 7: checked('success') } } });
  assert.equal(c.run('--push').status, 0);
  assert.equal(c.started().length, 1);
});

test('what is not committed, not pushed or has no gh behind it runs nothing and says what to do', { skip: windows }, () => {
  const c = checkout();
  const unpushed = c.run();
  assert.equal(unpushed.status, 2);
  assert.match(unpushed.out, /git push -u origin fix\/one, or give --push\. .*--here/);
  writeFileSync(path.join(c.root, 'b.txt'), 'changed\n');
  const dirty = c.run('--push');
  assert.equal(dirty.status, 2);
  assert.match(dirty.out, /commit first:\n.*b\.txt/);
  const out = checkout({ github: { signedOut: true } });
  const signedOut = out.run('--push');
  assert.equal(signedOut.status, 2);
  assert.match(signedOut.out, /gh auth login\. .*--here/);
  assert.equal(c.run('--landing').status, 2);
  for (const x of [c, out]) assert.deepEqual([x.started(), x.there()], [[], '']);
});

test('nothing private is pushed or started: a name of the list, a home folder and a secret, in a line, a message, a file name or the branch, also when a later commit took it out', { skip: windows }, () => {
  const refused = (c, what) => {
    const r = c.run('--push');
    assert.equal(r.status, 2, r.out);
    assert.match(r.out, what);
    assert.deepEqual([c.started(), c.there()], [[], ''], 'nothing left the computer');
  };
  const lines = checkout();
  lines.commit('c.txt', `fine\nseen at acmecorp\n${HOME_PATH}\n${TOKEN}\n`);
  lines.commit('c.txt', 'fine\n', 'taken out');
  refused(lines, /c\.txt:2: the name 'AcmeCorp'[^]*c\.txt:3: a path of a home folder[^]*c\.txt:4: a token of GitHub/);
  const message = checkout();
  message.commit('c.txt', 'fine\n', 'a change\n\nAsked for by Zed.');
  refused(message, /line 3 of its message: the name 'zed'/);
  const file = checkout();
  file.commit('AcmeCorp.txt', 'fine\n');
  refused(file, /the name of AcmeCorp\.txt/);
  refused(checkout({ branch: 'fix/acmecorp' }), /the name of the branch/);
});

test('nothing private hides in an empty file, a file that is no text, an author, the rest of a message or another way to write a letter', { skip: windows }, () => {
  const refused = (what, change) => {
    const c = checkout({ names: '\uFEFFAcmeCorp\nZ\u00f6e Quill\n' });
    change(c);
    const r = c.run('--push');
    assert.equal(r.status, 2, r.out);
    assert.match(r.out, what);
    assert.deepEqual([c.started(), c.there()], [[], ''], 'nothing left the computer');
  };
  refused(/the name of AcmeCorp list\.txt/, (c) => c.commit('AcmeCorp list.txt', ''));
  refused(/c\.bin: bytes that are no text/, (c) => c.commit('c.bin', Buffer.from('seen at AcmeCorp\n', 'utf16le')));
  refused(/c\.gz: bytes that are no text/, (c) => c.commit('c.gz', gzipSync('seen at AcmeCorp\n')));
  refused(/c\.txt:1: the name 'AcmeCorp'/, (c) => { writeFileSync(path.join(c.root, '.gitattributes'), '*.txt -diff\n'); c.commit('c.txt', 'seen at AcmeCorp\n'); });
  refused(/line 1 of its message: the name 'AcmeCorp'/, (c) => c.commit('c.txt', 'fine\n', 'one\u0001 seen at AcmeCorp'));
  refused(/its author: the name 'AcmeCorp'/, (c) => { c.git('config', 'user.email', 'jan@acmecorp.example'); c.commit('c.txt', 'fine\n'); });
  refused(/c\.txt:1: the name/, (c) => c.commit('c.txt', 'ask Zo\u0308e Quill\n'));
  refused(/evil\.txt:1: the name 'AcmeCorp'/, (c) => {
    c.git('checkout', '-q', '-b', 'side', 'main');
    c.commit('side.txt', 'fine\n');
    c.git('checkout', '-q', 'fix/one');
    c.git('merge', '-q', '--no-commit', 'side');
    c.commit('evil.txt', 'AcmeCorp\n', 'a merge');
  });
  const gone = checkout();
  gone.git('checkout', '-q', 'main');
  gone.commit('AcmeCorp.txt', '');
  gone.git('push', '-q', 'origin', 'main');
  gone.git('checkout', '-q', 'fix/one');
  gone.git('merge', '-q', 'main');
  gone.git('rm', '-q', 'AcmeCorp.txt');
  gone.git('commit', '-q', '-m', 'a public file goes');
  assert.equal(gone.run('--push').status, 0, 'taking away what is public already says nothing new');
});

test('a command is public on the page of its run, so it is read before anything is pushed or started', { skip: windows }, () => {
  for (const args of [['run', '--push', 'echo AcmeCorp'], ['check', '--push', `cat ${HOME_PATH}`], ['faults', '--push', 'src/AcmeCorp.mts']]) {
    const c = checkout();
    const r = c.command(...args);
    assert.equal(r.status, 2, r.out);
    assert.match(r.out, /the command .*: (?:the name 'AcmeCorp'|a path of a home folder)/);
    assert.deepEqual([c.started(), c.there()], [[], ''], 'nothing left the computer');
  }
});

test('a push takes the commit that was read and no tag along', { skip: windows }, () => {
  const c = checkout();
  c.git('config', 'push.followTags', 'true');
  c.git('tag', '-a', 'v-acmecorp', '-m', 'for AcmeCorp');
  assert.equal(c.run('--push').status, 0);
  assert.equal(c.there(), c.git('rev-parse', 'HEAD'));
  assert.equal(c.git('ls-remote', '--tags', 'origin'), '');
});

test('a run that took another commit of the branch says nothing of this one', { skip: windows }, () => {
  const c = checkout({ github: { run: { head_sha: 'f'.repeat(40) } } });
  const r = c.run('--push');
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /runs ffffffffffff and not this commit/);
  assert.doesNotMatch(r.out, /All green/);
});

test('--to names the branch on GitHub where the one here has another name, as in the checkout of a reviewer', { skip: windows }, () => {
  const c = checkout({ branch: 'fix/one' });
  c.git('push', '-q', 'origin', 'HEAD');
  c.git('checkout', '-q', '-b', 'review/one');
  c.commit('c.txt', 'mended\n');
  const r = c.run('--push', '--to', 'fix/one');
  assert.equal(r.status, 0, r.out);
  assert.equal(c.there(), c.git('rev-parse', 'HEAD'));
  assert.equal(c.git('ls-remote', 'origin', 'refs/heads/review/one'), '');
  assert.equal(c.started()[0][c.started()[0].indexOf('--ref') + 1], 'fix/one');
  assert.equal(c.run('--push', '--to', 'main').status, 2, 'main is nobody\'s to push from here');
});

test('without a list of names nothing goes out, and the refusal says where the list belongs; an empty one is a list', { skip: windows }, () => {
  const c = checkout({ names: null });
  const r = c.run('--push');
  assert.equal(r.status, 2);
  assert.ok(r.out.includes(c.env.RUNES_PRIVATE_NAMES), r.out);
  assert.equal(c.there(), '');
  writeFileSync(c.env.RUNES_PRIVATE_NAMES, '');
  assert.equal(c.run('--push').status, 0);
  assert.equal(c.there(), c.git('rev-parse', 'HEAD'));
});

test('the list is read from the settings folder of the user, and one that is missing is no list', () => {
  assert.equal(namesFile({ RUNES_PRIVATE_NAMES: '/x/names' }), '/x/names');
  assert.equal(namesFile({}), path.join(homedir(), '.config', 'private-names'));
  assert.equal(readNames(path.join(tmpdir(), 'runes-no-such-list')), undefined);
  assert.equal(privateIn(`see ${['', 'home', 'user', 'project'].join('/')}`, []), undefined, 'a user of examples');
  for (const [before, after] of [['', ','], ['', ':/x'], ['', '>'], ['file://', '/x'], ['/mnt/c', '/x'], ['-I', '/x']]) assert.match(privateIn(`${before}${HOME_PATH.split('/').slice(0, 3).join('/')}${after}`, []), /a path of a home folder/, before + after);
  assert.match(privateIn(['', 'home', 'bob-kowalski', 'x'].join('/'), []), /a path of a home folder/, 'more than a user of examples');
  for (const fine of [['', 'home', 'user.'], ['', 'home', '...'], ['https://api.example.com', 'users', 'me', 'repos'], ['Server', 'Users', 'UserManager.cs']]) assert.equal(privateIn(fine.join('/'), []), undefined, fine.join('/'));
  assert.match(privateIn(`-----BEGIN ${'PRIVATE'} KEY-----`, []), /private key/);
});

test('a name counts as a word of its own, whatever its length: a hyphen or an underscore makes a longer word of it, a dot, a slash or a space does not', () => {
  const cases = {
    quillby: { found: ['ask Quillby.', "Quillby's", 'ssh quillby:22', 'quillby.example.net', 'src/quillby.mts', 'at a@quillby.example', 'fix/quillby', '--quillby', 'QUILLBY - a note', '(quillby)', 'żółty quillby'], not: ['quillby-solutions', 'new-quillby', 'quillby_two', 'quillbyte', 'aquillby', 'quillbyż', 'quillby2'] },
    zed: { found: ['ask Zed.'], not: ['amazed by a zedonk', 'zed-lamp'] },
    'Orla Finch': { found: ['by Orla Finch', 'orla.finch@example.com', 'orla-finch', 'orla_finch', 'OrlaFinch', 'Orla  Finch,'], not: ['Orla saw a finch', 'orla-finch-two', 'orla finches'] },
    'tin-kettle': { found: ['tin-kettle', 'o/tin-kettle.git', 'Tin Kettle', 'TinKettle'], not: ['tin-kettles', 'my-tin-kettle', 'a tin for a kettle'] },
    'kettle.example': { found: ['https://kettle.example/a', 'www.kettle.example'], not: ['kettle.examples', 'a kettle, for example'] },
    '+++': { found: ['a +++ b'], not: ['a + b'] },
  };
  for (const [name, { found, not }] of Object.entries(cases)) {
    for (const line of found) assert.equal(privateIn(line, [name]), `the name '${name}' of the list`, line);
    for (const line of not) assert.equal(privateIn(line, [name]), undefined, line);
  }
});

test('work of other kinds comes back whole from its artifact, one job for each command, and further commands of a check beside its jobs', { skip: windows }, () => {
  const c = checkout({ github: { jobs: { 7: [job(1, 'work (command 1)'), job(2, 'work (command 2)', 'failure')] }, run: { conclusion: 'failure' }, artifacts: { 'work-0/log.txt': 'first said\n', 'work-1/log.txt': 'second said\n' } } });
  const r = c.command('run', '--push', 'echo one', "echo 'two'");
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /== echo one: green[^]*first said[^]*== echo 'two': RED, failure[^]*second said/);
  const inputs = c.started()[0];
  assert.ok(inputs.includes('checks=false'));
  const work = JSON.parse(inputs.find((a) => a.startsWith('work=')).slice(5));
  assert.deepEqual(work.map(({ slot, ...w }) => w), [{ name: 'command 1', run: 'echo one' }, { name: 'command 2', run: "echo 'two'" }]);
  assert.deepEqual(work.map((w) => w.slot).sort(), [1, 2]);
  assert.equal(c.command('run').status, 2, 'a run needs a command');
  assert.equal(c.command('nonsense').status, 2);

  // One artifact alone is unpacked without a folder of its own.
  const further = checkout({ github: { jobs: { 7: [...checked('success'), job(20, 'work (further 1)')] }, artifacts: { 'log.txt': 'further said\n' } } });
  const f = further.run('--push', 'npm run more');
  assert.equal(f.status, 0, f.out);
  assert.match(f.out, /== npm run more: green[^]*further said/);
  assert.ok(further.started()[0].includes('checks=true'));
});

test('a trial has one job for each language, and work never takes more than its two places', () => {
  const { checks, work } = KINDS.stall(['swift', 'bash']);
  assert.equal(checks, false);
  assert.deepEqual(work.map((w) => w.run), ['npm run trial:stall -- swift', 'npm run trial:stall -- bash']);
  assert.throws(() => KINDS.stall(['swift', '--sizes', '1024']), /knows no --sizes/);
  assert.throws(() => KINDS.cut(['cobol']), /no such reader: cobol/);
  assert.deepEqual([...new Set(asWork(KINDS.cut([]).work).map((w) => w.slot))], [1, 2]);
});

test('skipped tests are found in both ways a run prints them, and among the oracles of the corpus', () => {
  const log = plain('\uFEFF2026-01-01T00:00:00.0000000Z ok 1 - one # SKIP\r\n2026-01-01T00:00:00.0000000Z \u001B[90m﹣ two (0.1ms) # no zsh\u001B[39m\nSKIPPED, not passed:\n  go: no toolchain\nend\n  not one\n');
  assert.deepEqual(skipsIn(log), ['one: no reason given', 'two: no zsh', 'go: no toolchain']);
});

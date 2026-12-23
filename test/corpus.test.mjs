// scripts/corpus.mjs end to end over a throwaway repository fetched through a file:// URL: a golden is made, an edge change makes the gate fail naming the file, the line and the target, an entry in the explanations makes it pass, and a fetch that fails or an entry that does not parse fails the run instead of being skipped. The real corpus never runs here; it runs from npm run corpus.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'corpus.mjs');
const hasPython311 = spawnSync('python3', ['-I', '-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)']).status === 0;
const { pythonOracleRoots } = await import(pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'python-oracle-roots.mjs')).href);
const tmp = mkdtempSync(join(tmpdir(), 'runes-corpus-'));
const EMPTY_GITCONFIG = join(tmp, 'gitconfig-empty');
writeFileSync(EMPTY_GITCONFIG, '');
const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Runes Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Runes Test', GIT_COMMITTER_EMAIL: 'test@example.invalid',
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: EMPTY_GITCONFIG,
};
delete ENV.RUNES_CORPUS_DIR;

const git = (cwd, ...args) => execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', '-c', 'core.autocrlf=false', ...args], { cwd, env: ENV, encoding: 'utf8' }).trim();
const put = (root, rel, text) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};

const PLUG_ENTRY = '- `plug` `typescript:false-edge` `app.js:1` `plug` `tools/plug/index.js` `unresolved in the repository`';

let source;
let commit;
let work;

/** One run of the corpus script over the fixture's manifest, goldens, explanations and cache. */
function corpus(command, ...extra) {
  const res = spawnSync(process.execPath, [SCRIPT, command, '--manifest', join(work, 'manifest.json'), '--goldens', join(work, 'goldens'), '--explained', join(work, 'explained.md'), '--cache', join(work, 'cache'), ...extra], { env: ENV, encoding: 'utf8' });
  return { code: res.status, out: `${res.stdout}${res.stderr}` };
}

function manifest(repos) {
  writeFileSync(join(work, 'manifest.json'), JSON.stringify({ schema: 'runes-corpus/1', repositories: repos }));
}

const fixture = () => ({ id: 'fixture', url: pathToFileURL(source).href, commit, tier: 'routine' });
const goldenFile = () => join(work, 'goldens', 'fixture.edges');

before(() => {
  source = join(tmp, 'source');
  mkdirSync(source);
  git(source, 'init', '-q');
  put(source, 'app/main.js', "const util = require('../lib/util');\nconst other = require('../lib/other');\nmodule.exports = () => util() + other();\n");
  put(source, 'lib/util.js', 'module.exports = () => 1;\n');
  put(source, 'lib/other.js', 'module.exports = () => 2;\n');
  put(source, 'assets/clip.ts', 'G\0\0\0binary transport stream');
  git(source, 'add', '.');
  git(source, 'commit', '-q', '-m', 'fixture');
  commit = git(source, 'rev-parse', 'HEAD');
  // A second commit the pin does not name: the fetch takes the pinned commit, not the branch tip.
  put(source, 'app/later.js', "require('../lib/util');\n");
  git(source, 'add', '.');
  git(source, 'commit', '-q', '-m', 'later');
});

after(() => rmSync(tmp, { recursive: true, force: true }));

describe('the corpus gate', () => {
  before(() => {
    work = join(tmp, 'work');
    mkdirSync(work);
    manifest([fixture()]);
  });

  test('update writes a golden of the pinned commit: one sorted line per resolved reference, binaries not parsed', () => {
    const r = corpus('update');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /new {2}fixture @[0-9a-f]{10}: 3 files parsed, 1 binary skipped, 2 edges/);
    assert.equal(readFileSync(goldenFile(), 'utf8'), `# runes corpus golden: fixture at ${commit}\napp/main.js:1\tlib/util.js\napp/main.js:2\tlib/other.js\n`);
    assert.ok(readdirSync(join(work, 'cache')).includes(`fixture@${commit}`));
  });

  test('verify passes on an unchanged golden and reuses the fetched clone', () => {
    const r = corpus('verify');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /ok {3}fixture .*0 added, 0 removed/);
    assert.match(r.out, /corpus verify: passed/);
  });

  test('several repositories at a time give the same lines and the same end as one after another, and fetch brings the clones and checks nothing', () => {
    const goldenOfSecond = join(work, 'goldens', 'second.edges');
    manifest([fixture(), { ...fixture(), id: 'second' }]);
    try {
      const fetched = corpus('fetch', '--cache', join(work, 'fetched'));
      assert.equal(fetched.code, 0, fetched.out);
      assert.deepEqual(readdirSync(join(work, 'fetched')).sort(), [`fixture@${commit}`, `second@${commit}`]);
      assert.equal(existsSync(goldenOfSecond), false);

      const told = (r) => ({ ...r, out: r.out.replace(/[\d.]+ s\b/g, 'x s') });
      writeFileSync(goldenOfSecond, readFileSync(goldenFile(), 'utf8').replace('fixture', 'second'));
      const green = told(corpus('verify', '--jobs', '2'));
      assert.equal(green.code, 0, green.out);
      assert.deepEqual(green, told(corpus('verify')));
      writeFileSync(goldenOfSecond, `# runes corpus golden: second at ${commit}\napp/main.js:1\tlib/util.js\n`);
      const red = told(corpus('verify', '--jobs', '2'));
      assert.equal(red.code, 1, red.out);
      assert.match(red.out, /UNEXPLAINED \+ app\/main\.js:2 -> lib\/other\.js/);
      assert.deepEqual(red, told(corpus('verify')));
    } finally {
      rmSync(goldenOfSecond, { force: true });
      manifest([fixture()]);
    }
  });

  test('a clone made under other sparse patterns is fetched again, never read as it stands', () => {
    manifest([{ ...fixture(), sparse: ['/app/'] }]);
    try {
      const narrow = corpus('verify');
      assert.match(narrow.out, /1 files parsed/, narrow.out);
    } finally {
      manifest([fixture()]);
    }
    const whole = corpus('verify');
    assert.equal(whole.code, 0, whole.out);
    assert.match(whole.out, /3 files parsed/);
  });

  test('an edge change the explanations do not cover fails verify and update, naming the file, the line and the target', () => {
    // The golden as an older resolver would have left it: one edge more, one edge fewer.
    writeFileSync(goldenFile(), `# runes corpus golden: fixture at ${commit}\napp/main.js:1\tlib/util.js\napp/main.js:3\tlib/util.js\n`);
    const before = readFileSync(goldenFile(), 'utf8');
    const v = corpus('verify');
    assert.equal(v.code, 1, v.out);
    assert.match(v.out, /UNEXPLAINED \+ app\/main\.js:2 -> lib\/other\.js/);
    assert.match(v.out, /UNEXPLAINED - app\/main\.js:3 -> lib\/util\.js/);
    assert.match(v.out, /corpus verify: FAILED/);
    const u = corpus('update');
    assert.equal(u.code, 1, u.out);
    assert.match(u.out, /the golden is not rewritten while a change is unexplained/);
    assert.equal(readFileSync(goldenFile(), 'utf8'), before);
  });

  test('entries in the explanations make verify pass, and update then rewrites the golden', () => {
    writeFileSync(join(work, 'explained.md'), [
      '# Explained',
      '',
      '```',
      '- `not-a-repository` `+` `x:1` `y`: an example inside a fence is not read',
      '```',
      '',
      '- `fixture` `+` `app/main.js:2` `lib/other.js`: the second require now binds',
      '- `fixture` `-` `app/main.js:*` `lib/util.js`: the stale line is gone',
      '',
    ].join('\n'));
    const v = corpus('verify');
    assert.equal(v.code, 0, v.out);
    assert.match(v.out, /1 added, 1 removed, 2 explained/);
    const u = corpus('update');
    assert.equal(u.code, 0, u.out);
    assert.match(u.out, /upd {2}fixture/);
    assert.equal(readFileSync(goldenFile(), 'utf8'), `# runes corpus golden: fixture at ${commit}\napp/main.js:1\tlib/util.js\napp/main.js:2\tlib/other.js\n`);
  });

  test('an entry that does not parse, gives no reason or names no repository of the manifest fails the run', () => {
    for (const bad of ['- `fixture` `+` `app/main.js` `lib/other.js`: no line', '- `fixture` `+` `app/main.js:2` `lib/other.js`:', '- `elsewhere` `+` `app/main.js:2` `lib/other.js`: unknown', '- `fixture` `?` `app/main.js:2` `lib/other.js`: bad kind']) {
      writeFileSync(join(work, 'explained.md'), `${bad}\n`);
      const r = corpus('verify');
      assert.equal(r.code, 1, `${bad}\n${r.out}`);
      assert.match(r.out, /corpus: explained\.md:1: /);
    }
    writeFileSync(join(work, 'explained.md'), '');
  });

  test('a kind no comparison reports is refused with its line, so a misspelt oracle kind cannot explain nothing', () => {
    writeFileSync(join(work, 'explained.md'), ['# Explained', '', '- `fixture` `typescript:false-edges` `app/main.js:2` `../lib/other` `lib/other.js` `unresolved in the repository`: a misspelt kind', ''].join('\n'));
    const r = corpus('verify');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /corpus: explained\.md:3: no comparison reports the kind 'typescript:false-edges'; it must be \+, - or one of typescript:false-edge, /);
    writeFileSync(join(work, 'explained.md'), '');
  });

  /** A `file:` dependency: npm links tools/plug into node_modules and Runes binds it; TypeScript reads no package manager manifest and finds nothing. Makes it the manifest and returns the entry that explains that one disagreement. */
  function plugFixture() {
    const plugRepo = join(tmp, 'plug');
    if (existsSync(plugRepo)) {
      manifest([{ id: 'plug', url: pathToFileURL(plugRepo).href, commit: git(plugRepo, 'rev-parse', 'HEAD'), tier: 'routine' }]);
      return PLUG_ENTRY;
    }
    mkdirSync(plugRepo);
    git(plugRepo, 'init', '-q');
    put(plugRepo, 'package.json', JSON.stringify({ name: 'app', devDependencies: { plug: 'file:./tools/plug' } }));
    put(plugRepo, 'tools/plug/package.json', JSON.stringify({ name: 'plug', main: 'index.js' }));
    put(plugRepo, 'tools/plug/index.js', 'module.exports = 1;\n');
    put(plugRepo, 'app.js', "const plug = require('plug');\nmodule.exports = plug;\n");
    git(plugRepo, 'add', '.');
    git(plugRepo, 'commit', '-q', '-m', 'plug');
    manifest([{ id: 'plug', url: pathToFileURL(plugRepo).href, commit: git(plugRepo, 'rev-parse', 'HEAD'), tier: 'routine' }]);
    return PLUG_ENTRY;
  }

  // A file no tsconfig covers. TypeScript's own default for it, node10, reads no `exports`: it would take `legacy.js` by the package's `main` and find nothing in a package that has only `exports`, so it could not check the conditions Runes enters for such a file. A dynamic import() in a CommonJS file enters `import`, as Node enters it, not the file's `require`.
  test('the TypeScript oracle reads a package\'s exports for a file no tsconfig covers, with the conditions Node enters, and a relative path as before', () => {
    const repo = join(tmp, 'conditions');
    mkdirSync(repo);
    git(repo, 'init', '-q');
    put(repo, 'package.json', JSON.stringify({ name: 'root', private: true, workspaces: ['packages/*'] }));
    put(repo, 'packages/lib/package.json', JSON.stringify({ name: 'lib', main: './legacy.js', exports: { '.': { 'react-server': './server.js', node: './node.js', default: './browser.js' } } }));
    for (const file of ['legacy', 'server', 'node', 'browser']) put(repo, `packages/lib/${file}.js`, 'module.exports = 1;\n');
    put(repo, 'packages/dual/package.json', JSON.stringify({ name: 'dual', exports: { '.': { import: './esm.mjs', require: './cjs.cjs' } } }));
    put(repo, 'packages/dual/esm.mjs', 'export default 1;\n');
    put(repo, 'packages/dual/cjs.cjs', 'module.exports = 1;\n');
    put(repo, 'util.js', 'module.exports = 1;\n');
    put(repo, 'app.js', "const lib = require('lib');\nconst dual = require('dual');\nconst util = require('./util');\nconst lazy = import('dual');\nmodule.exports = [lib, dual, util, lazy];\n");
    put(repo, 'app.mjs', "import dual from 'dual';\nimport util from './util';\nexport default [dual, util];\n");
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'conditions');
    manifest([{ id: 'conditions', url: pathToFileURL(repo).href, commit: git(repo, 'rev-parse', 'HEAD'), tier: 'routine' }]);
    writeFileSync(join(work, 'explained.md'), '');
    const made = corpus('update');
    assert.equal(made.code, 0, made.out);
    assert.deepEqual(readFileSync(join(work, 'goldens', 'conditions.edges'), 'utf8').split('\n').filter((l) => l !== '' && !l.startsWith('#')), [
      'app.js:1\tpackages/lib/node.js',
      'app.js:2\tpackages/dual/cjs.cjs',
      'app.js:3\tutil.js',
      'app.js:4\tpackages/dual/esm.mjs',
      'app.mjs:1\tpackages/dual/esm.mjs',
      'app.mjs:2\tutil.js',
    ]);
    const r = corpus('oracles');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /ok {3}conditions .*checked: typescript 6; 0 disagreements/);
    manifest([fixture()]);
  });

  // A file a tsconfig covers. Its module format comes from the config and the package, and a `require()` call or a dynamic `import()` in it enters the branch of its own form whatever that format is, as in a file no tsconfig covers.
  test('the TypeScript oracle reads the call form of a require() and an import() in a file a tsconfig covers', () => {
    const repo = join(tmp, 'covered-forms');
    mkdirSync(repo);
    git(repo, 'init', '-q');
    put(repo, 'package.json', JSON.stringify({ name: 'root', private: true, workspaces: ['packages/*'] }));
    put(repo, 'tsconfig.json', JSON.stringify({ compilerOptions: { module: 'nodenext', moduleResolution: 'nodenext', allowJs: true, noEmit: true }, include: ['app.js'] }));
    put(repo, 'packages/dual/package.json', JSON.stringify({ name: 'dual', exports: { '.': { import: './esm.mjs', require: './cjs.cjs' } } }));
    put(repo, 'packages/dual/esm.mjs', 'export default 1;\n');
    put(repo, 'packages/dual/cjs.cjs', 'module.exports = 1;\n');
    put(repo, 'app.js', "const dual = require('dual');\nconst lazy = import('dual');\nmodule.exports = [dual, lazy];\n");
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'covered forms');
    manifest([{ id: 'covered-forms', url: pathToFileURL(repo).href, commit: git(repo, 'rev-parse', 'HEAD'), tier: 'routine' }]);
    writeFileSync(join(work, 'explained.md'), '');
    const made = corpus('update');
    assert.equal(made.code, 0, made.out);
    assert.deepEqual(readFileSync(join(work, 'goldens', 'covered-forms.edges'), 'utf8').split('\n').filter((l) => l !== '' && !l.startsWith('#')), [
      'app.js:1\tpackages/dual/cjs.cjs',
      'app.js:2\tpackages/dual/esm.mjs',
    ]);
    const r = corpus('oracles');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /ok {3}covered-forms .*checked: typescript 2; 0 disagreements/);
    manifest([fixture()]);
  });

  test('an explanation that matches no disagreement is named, and fails the run under --strict', () => {
    const entry = plugFixture();
    const stale = '- `plug` `typescript:false-edge` `app.js:7` `plug` `tools/plug/index.js` `unresolved in the repository`';
    writeFileSync(join(work, 'explained.md'), `${entry}: a file: dependency npm links and TypeScript does not read\n${stale}: a disagreement that is gone\n`);
    const lax = corpus('oracles');
    assert.equal(lax.code, 0, lax.out);
    assert.match(lax.out, /ok {3}plug .*1 disagreements, 1 explained/);
    assert.match(lax.out, /1 explanations of plug match no disagreement of this run:\n {4}UNUSED explained\.md:2: /);
    const strict = corpus('oracles', '--strict');
    assert.equal(strict.code, 1, strict.out);
    assert.match(strict.out, /UNUSED explained\.md:2: /);
    assert.match(strict.out, /--strict: an explanation that matches no disagreement fails the run/);
    writeFileSync(join(work, 'explained.md'), `${entry}: a file: dependency npm links and TypeScript does not read\n`);
    const clean = corpus('oracles', '--strict');
    assert.equal(clean.code, 0, clean.out);
    writeFileSync(join(work, 'explained.md'), '');
    manifest([fixture()]);
  });

  test('an oracle explanation names both answers and stops matching when either of them changes', () => {
    const entry = plugFixture();
    writeFileSync(join(work, 'explained.md'), '');
    const bare = corpus('oracles');
    assert.equal(bare.code, 1, bare.out);
    // The unexplained disagreement is printed as the entry that would explain it.
    assert.ok(bare.out.includes(`UNEXPLAINED ${entry}\n`), bare.out);
    writeFileSync(join(work, 'explained.md'), `${entry}: a file: dependency npm links and TypeScript does not read\n`);
    const exact = corpus('oracles');
    assert.equal(exact.code, 0, exact.out);
    assert.match(exact.out, /ok {3}plug .*1 disagreements, 1 explained/);
    for (const [changed, moved] of [['`tools/plug/index.js`', '`tools/plug/other.js`'], ['`unresolved in the repository`', '`tools/plug/index.js`']]) {
      writeFileSync(join(work, 'explained.md'), `${entry.replace(changed, moved)}: written for another answer\n`);
      const r = corpus('oracles');
      assert.equal(r.code, 1, `${moved}\n${r.out}`);
      assert.match(r.out, /FAIL plug .*1 disagreements, 0 explained/);
      assert.match(r.out, /1 explanations of plug match no disagreement of this run:\n {4}UNUSED explained\.md:1: /);
    }
    // An oracle entry without its answers is refused, not read as explaining every answer.
    writeFileSync(join(work, 'explained.md'), '- `plug` `typescript:false-edge` `app.js:1` `plug`: no answers\n');
    const short = corpus('oracles');
    assert.equal(short.code, 1, short.out);
    assert.match(short.out, /corpus: explained\.md:1: an oracle entry names both answers it explains after the subject/);
    writeFileSync(join(work, 'explained.md'), '');
    manifest([fixture()]);
  });

  // The go command lists no package under testdata for `./...`, yet imports one by its import path; the stub does the same, so the oracle runs where go is not installed. Where it is, the real one answers too.
  const GO_STUB = [
    '#!/usr/bin/env node',
    "const fs = require('fs'); const path = require('path');",
    'const args = process.argv.slice(2);',
    "if (args[0] === 'version') { console.log('go version stub'); process.exit(0); }",
    "if (args[0] !== 'list') process.exit(2);",
    "const mod = /^module\\s+(\\S+)/m.exec(fs.readFileSync('go.mod', 'utf8'))[1];",
    "const hasGo = (d) => fs.existsSync(d) && fs.readdirSync(d).some((f) => f.endsWith('.go'));",
    'const out = [];',
    "const walk = (d, rel) => { if (hasGo(d)) out.push({ ImportPath: rel ? `${mod}/${rel}` : mod, Dir: d }); for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory() && !['testdata', 'vendor'].includes(e.name) && !/^[._]/.test(e.name)) walk(path.join(d, e.name), rel ? `${rel}/${e.name}` : e.name); };",
    "for (const p of args.slice(1).filter((a) => !a.startsWith('-'))) {",
    "  if (p === './...') walk(process.cwd(), '');",
    "  else if (p.startsWith(`${mod}/`) && hasGo(path.join(process.cwd(), p.slice(mod.length + 1)))) out.push({ ImportPath: p, Dir: path.join(process.cwd(), p.slice(mod.length + 1)) });",
    "  else out.push({ ImportPath: p, Error: { Err: 'no package' } });",
    '}',
    "process.stdout.write(out.map((o) => JSON.stringify(o, null, '\\t')).join('\\n') + '\\n');",
    '',
  ].join('\n');
  const realGo = spawnSync('go', ['version'], { encoding: 'utf8' }).status === 0;

  for (const which of ['stub', 'real']) {
    test(`the Go oracle asks go list for an import path that ./... leaves out, a package under testdata (${which} go)`, { skip: which === 'stub' ? process.platform === 'win32' && 'the stub is a script with a shebang' : !realGo && 'go is not installed' }, () => {
      const goRepo = join(tmp, `go-${which}`);
      mkdirSync(goRepo);
      git(goRepo, 'init', '-q');
      put(goRepo, 'go.mod', 'module example.com/m\n\ngo 1.21\n');
      put(goRepo, 'a/a.go', 'package a\n\nimport "example.com/m/testdata/proto"\n\nvar X = proto.Y\n');
      put(goRepo, 'testdata/proto/p.go', 'package proto\n\nvar Y = 1\n');
      git(goRepo, 'add', '.');
      git(goRepo, 'commit', '-q', '-m', 'go');
      manifest([{ id: 'gomod', url: pathToFileURL(goRepo).href, commit: git(goRepo, 'rev-parse', 'HEAD'), tier: 'routine' }]);
      const env = { ...ENV };
      if (which === 'stub') {
        const bin = join(tmp, 'go-stub-bin');
        mkdirSync(bin, { recursive: true });
        writeFileSync(join(bin, 'go'), GO_STUB, { mode: 0o755 });
        env.PATH = `${bin}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH}`;
      }
      const r = spawnSync(process.execPath, [SCRIPT, 'oracles', '--manifest', join(work, 'manifest.json'), '--explained', join(work, 'explained.md'), '--cache', join(work, 'cache')], { env, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(r.stdout, /ok {3}gomod .*checked: go 1; 0 disagreements/);
      manifest([fixture()]);
    });
  }

  const CC_STUB = (message) => [
    '#!/usr/bin/env node',
    "if (process.argv.includes('--version')) process.exit(0);",
    `process.stderr.write(process.argv[process.argv.length - 1] + ${JSON.stringify(message)} + '\\nsecond line\\n');`,
    'process.exit(1);',
    '',
  ].join('\n');

  for (const [compiler, message] of [['gcc', ':1:2: error: #error "stop here"'], ['clang', ':1:2: error: "stop here"'], ['a compiler that does not quote it', ':1:2: error: stop here']]) {
    test(`a preprocessor that stops at an #error gives one answer on every compiler (${compiler})`, { skip: process.platform === 'win32' && 'the stub is a script with a shebang' }, () => {
      const cRepo = join(tmp, 'c-error');
      if (!existsSync(cRepo)) {
        mkdirSync(cRepo);
        git(cRepo, 'init', '-q');
        put(cRepo, 'a.c', '#include "a.h"\n');
        put(cRepo, 'a.h', '#define A 1\n');
        git(cRepo, 'add', '.');
        git(cRepo, 'commit', '-q', '-m', 'c');
      }
      manifest([{ id: 'cerr', url: pathToFileURL(cRepo).href, commit: git(cRepo, 'rev-parse', 'HEAD'), tier: 'routine', c: { include: [''] } }]);
      writeFileSync(join(work, 'explained.md'), '- `cerr` `c:unreadable` `a.c:0` `a.c` `not compared` `cc -MM failed: a.c:1:2: error: stop here`: the preprocessor stops at an #error here\n');
      const bin = join(tmp, `cc-stub-bin-${compiler.replace(/\W+/g, '-')}`);
      mkdirSync(bin, { recursive: true });
      writeFileSync(join(bin, 'cc'), CC_STUB(message), { mode: 0o755 });
      const r = spawnSync(process.execPath, [SCRIPT, 'oracles', '--manifest', join(work, 'manifest.json'), '--explained', join(work, 'explained.md'), '--cache', join(work, 'cache')], { env: { ...ENV, PATH: `${bin}:${process.env.PATH}` }, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(r.stdout, /ok {3}cerr .*1 disagreements, 1 explained/);
      writeFileSync(join(work, 'explained.md'), '');
      manifest([fixture()]);
    });
  }

  // The preprocessor's answer for a file that tests a system header's macro (hiredis's ssl.c stops at an #error without OpenSSL 1.0.2 headers) must not depend on which headers the machine has installed: in the compiler's standard directories (a sysroot stands in for them here), or on the include paths of the environment. One explanation then matches on every machine, and --strict gives one verdict.
  const realCc = process.platform === 'win32' ? undefined : spawnSync('sh', ['-c', 'command -v cc'], { encoding: 'utf8' }).stdout?.trim() || undefined;
  const headerConditions = [
    ['without the header', () => ({})],
    ['with the header in the compiler\'s standard directories', (sys) => {
      const bin = join(tmp, 'cc-sysroot-bin');
      mkdirSync(bin, { recursive: true });
      put(sys, 'root/usr/include/marker.h', '#define MARKER_VERSION 3\n');
      writeFileSync(join(bin, 'cc'), `#!/bin/sh\nexec '${realCc}' '--sysroot=${join(sys, 'root')}' "$@"\n`, { mode: 0o755 });
      return { PATH: `${bin}:${process.env.PATH}` };
    }],
    ['with the header on C_INCLUDE_PATH', (sys) => ({ C_INCLUDE_PATH: join(sys, 'env') })],
    ['with the header on CPATH', (sys) => ({ CPATH: join(sys, 'env') })],
  ];
  for (const [condition, envOf] of headerConditions) {
    test(`a file that stops at an #error unless a system header says otherwise gets one answer from the C oracle, and one verdict under --strict (${condition})`, { skip: realCc === undefined && 'no cc on PATH (the sysroot wrapper is a shell script)' }, () => {
      const cRepo = join(tmp, 'c-sys');
      const sys = join(tmp, 'c-sys-headers');
      if (!existsSync(cRepo)) {
        mkdirSync(cRepo);
        git(cRepo, 'init', '-q');
        put(cRepo, 'a.c', '#include "a.h"\n#include <marker.h>\n#if MARKER_VERSION < 2\n#error "needs marker 2"\n#endif\n');
        put(cRepo, 'a.h', '#define A 1\n');
        git(cRepo, 'add', '.');
        git(cRepo, 'commit', '-q', '-m', 'c');
        put(sys, 'env/marker.h', '#define MARKER_VERSION 3\n');
      }
      manifest([{ id: 'csys', url: pathToFileURL(cRepo).href, commit: git(cRepo, 'rev-parse', 'HEAD'), tier: 'routine', c: { include: [''] } }]);
      writeFileSync(join(work, 'explained.md'), '- `csys` `c:unreadable` `a.c:0` `a.c` `not compared` `cc -MM failed: a.c:4:2: error: needs marker 2`: the preprocessor stops at an #error without the marker header\n');
      const extra = envOf(sys);
      const env = { ...ENV, ...extra };
      for (const name of ['CPATH', 'C_INCLUDE_PATH', 'CPLUS_INCLUDE_PATH', 'OBJC_INCLUDE_PATH']) if (!(name in extra)) delete env[name];
      const r = spawnSync(process.execPath, [SCRIPT, 'oracles', '--strict', '--manifest', join(work, 'manifest.json'), '--explained', join(work, 'explained.md'), '--cache', join(work, 'cache')], { env, encoding: 'utf8' });
      writeFileSync(join(work, 'explained.md'), '');
      manifest([fixture()]);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(r.stdout, /ok {3}csys .*; 1 disagreements, 1 explained/);
    });
  }

  test('two runs at once over one cache each write their report to a place of their own, and each report names the Runes tree it ran on', async () => {
    // Two Runes trees, each a git checkout whose dist is this one's: one clean, one with a change it has not committed.
    const tree = (name, dirty) => {
      const dir = join(tmp, name);
      mkdirSync(dir);
      git(dir, 'init', '-q');
      symlinkSync(join(dirname(SCRIPT), '..', 'dist'), join(dir, 'dist'));
      put(dir, 'README.md', `${name}\n`);
      git(dir, 'add', '.');
      git(dir, 'commit', '-q', '-m', name);
      if (dirty) put(dir, 'README.md', `${name}, changed\n`);
      return { dir, head: git(dir, 'rev-parse', 'HEAD') };
    };
    const trees = [tree('runes-a', false), tree('runes-b', true)];
    // A golden of 150 edges the fixture does not have: more unexplained changes than a run prints, so each run writes its report.
    const goldens = join(work, 'goldens-reports');
    put(goldens, 'fixture.edges', `# runes corpus golden: fixture at ${commit}\napp/main.js:1\tlib/util.js\napp/main.js:2\tlib/other.js\n${Array.from({ length: 150 }, (_, i) => `gone/f${String(i).padStart(3, '0')}.js:1\tlib/util.js\n`).join('')}`);
    const run = (t) => new Promise((resolve) => {
      const child = spawn(process.execPath, [SCRIPT, 'verify', '--manifest', join(work, 'manifest.json'), '--goldens', goldens, '--explained', join(work, 'explained.md'), '--cache', join(work, 'cache'), '--runes', t.dir], { env: ENV });
      let out = '';
      child.stdout.on('data', (d) => { out += d; });
      child.stderr.on('data', (d) => { out += d; });
      child.on('close', (code) => resolve({ code, out }));
    });
    const runs = await Promise.all(trees.map(run));
    const files = runs.map((r) => {
      assert.equal(r.code, 1, r.out);
      const m = /\.\.\. and 50 more; the whole list is in (.+)\n/.exec(r.out);
      assert.ok(m, r.out);
      return m[1];
    });
    assert.notEqual(files[0], files[1]);
    const [clean, dirty] = files.map((f) => readFileSync(f, 'utf8').split('\n'));
    assert.deepEqual(clean.slice(0, 2), [`# runes corpus verify report: fixture at ${commit}`, `# runes tree: ${trees[0].dir} at ${trees[0].head}`]);
    assert.deepEqual(dirty.slice(0, 2), [`# runes corpus verify report: fixture at ${commit}`, `# runes tree: ${trees[1].dir} at ${trees[1].head}, with uncommitted changes`]);
    for (const lines of [clean, dirty]) assert.equal(lines.filter((l) => l.startsWith('- gone/')).length, 150);
    assert.match(runs[1].out, new RegExp(`^corpus verify: 1 repositories, Runes .* at ${trees[1].head}, with uncommitted changes, cache `, 'm'));
  });

  test('a golden made at another commit than the pin fails verify and is replaced by update', () => {
    writeFileSync(goldenFile(), `# runes corpus golden: fixture at ${'0'.repeat(40)}\n`);
    const v = corpus('verify');
    assert.equal(v.code, 1, v.out);
    assert.match(v.out, /the golden was made at 0{40}, the manifest pins/);
    const u = corpus('update', '--only', 'fixture');
    assert.equal(u.code, 0, u.out);
    assert.match(readFileSync(goldenFile(), 'utf8'), new RegExp(`^# runes corpus golden: fixture at ${commit}\n`));
  });

  test('a repository that cannot be fetched fails the run loudly and leaves nothing that looks fetched', () => {
    manifest([fixture(), { id: 'missing', url: pathToFileURL(join(tmp, 'no-such-repository')).href, commit: 'f'.repeat(40), tier: 'routine' }]);
    const r = corpus('verify');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /corpus: fetch of missing \(.*\) failed/);
    assert.ok(!existsSync(join(work, 'cache', `missing@${'f'.repeat(40)}`)));
    manifest([fixture()]);
  });

  test('a manifest pin that is not a full SHA is refused before anything is fetched', () => {
    manifest([{ ...fixture(), commit: commit.slice(0, 12) }]);
    const r = corpus('verify');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /the commit must be a full 40-character SHA/);
    manifest([fixture()]);
  });

  test('--only names a repository of the manifest, and the heavy tier is not run by default', () => {
    manifest([fixture(), { ...fixture(), id: 'heavy-one', tier: 'heavy' }]);
    const unknown = corpus('verify', '--only', 'nope');
    assert.equal(unknown.code, 1, unknown.out);
    assert.match(unknown.out, /--only names no repository of the manifest: nope/);
    const routine = corpus('verify');
    assert.equal(routine.code, 0, routine.out);
    assert.match(routine.out, /corpus verify: 1 repositories/);
    const heavy = corpus('verify', '--tier', 'heavy');
    assert.equal(heavy.code, 1, heavy.out);
    assert.match(heavy.out, /FAIL heavy-one .*no golden yet/);
    manifest([fixture()]);
  });

  test('gate, the default command, runs the edges and the oracles over one resolution, and an edge change fails it with the oracles still reported', () => {
    const golden = readFileSync(goldenFile(), 'utf8');
    for (const r of [corpus('gate'), spawnSync(process.execPath, [SCRIPT, '--manifest', join(work, 'manifest.json'), '--goldens', join(work, 'goldens'), '--explained', join(work, 'explained.md'), '--cache', join(work, 'cache')], { env: ENV, encoding: 'utf8' })]) {
      const out = r.out ?? `${r.stdout}${r.stderr}`;
      assert.equal(r.code ?? r.status, 0, out);
      assert.match(out, /^corpus gate: 1 repositories/m);
      assert.match(out, /ok {3}fixture .*0 added, 0 removed/);
      assert.match(out, /ok {3}fixture .*checked: typescript 2; 0 disagreements/);
      assert.match(out, /corpus gate: passed/);
    }
    writeFileSync(goldenFile(), `${golden}app/main.js:3\tlib/util.js\n`);
    const edges = corpus('gate');
    assert.equal(edges.code, 1, edges.out);
    assert.match(edges.out, /UNEXPLAINED - app\/main\.js:3 -> lib\/util\.js/);
    // The oracles still run when the edges fail, so one run shows both.
    assert.match(edges.out, /ok {3}fixture .*checked: typescript 2/);
    assert.match(edges.out, /corpus gate: FAILED \(1\)/);
    writeFileSync(goldenFile(), golden);
  });

  test('oracles through a cache reached by a symbolic link (as the temporary directory of macOS is) agree on the fixture as through its real path', () => {
    const real = join(tmp, 'real-cache');
    mkdirSync(real, { recursive: true });
    const linked = join(tmp, 'linked-cache');
    // A junction needs no privilege on Windows; elsewhere the type is ignored.
    symlinkSync(real, linked, 'junction');
    const r = corpus('oracles', '--cache', linked);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /ok {3}fixture .*checked: typescript 2; 0 disagreements/);
  });

  test('oracles: TypeScript agrees on the fixture, and a skipped oracle is reported as not passed, failing under --strict', () => {
    const r = corpus('oracles');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /ok {3}fixture .*checked: typescript 2; 0 disagreements/);
    const pyRepo = join(tmp, 'py');
    mkdirSync(pyRepo);
    git(pyRepo, 'init', '-q');
    put(pyRepo, 'pyproject.toml', '[project]\nname = "pkg"\n');
    put(pyRepo, 'pkg/__init__.py', '');
    put(pyRepo, 'pkg/a.py', 'from pkg import b\n');
    put(pyRepo, 'pkg/b.py', 'X = 1\n');
    git(pyRepo, 'add', '.');
    git(pyRepo, 'commit', '-q', '-m', 'py');
    manifest([{ id: 'py', url: pathToFileURL(pyRepo).href, commit: git(pyRepo, 'rev-parse', 'HEAD'), tier: 'routine' }]);
    const noPython = { ...ENV, RUNES_CORPUS_PYTHON: 'runes-corpus-no-such-python' };
    const lax = spawnSync(process.execPath, [SCRIPT, 'oracles', '--manifest', join(work, 'manifest.json'), '--explained', join(work, 'explained.md'), '--cache', join(work, 'cache')], { env: noPython, encoding: 'utf8' });
    assert.equal(lax.status, 0, lax.stdout + lax.stderr);
    assert.match(lax.stdout, /ok {3}py .*checked: python SKIPPED/);
    assert.match(lax.stdout, /SKIPPED, not passed \(1\):\n {2}py python: runes-corpus-no-such-python is not available/);
    assert.match(lax.stdout, /This is not a full oracle run/);
    const strict = spawnSync(process.execPath, [SCRIPT, 'oracles', '--strict', '--manifest', join(work, 'manifest.json'), '--explained', join(work, 'explained.md'), '--cache', join(work, 'cache')], { env: noPython, encoding: 'utf8' });
    assert.equal(strict.status, 1, strict.stdout + strict.stderr);
    assert.match(strict.stdout, /--strict: a skipped oracle fails the run/);
    manifest([fixture()]);
  });

  // A test beside lib/ imports the package that where = ["lib"] puts on sys.path; Runes resolves it there since 1.2.0, and so must PathFinder searching the oracle's roots.
  test('the Python oracle searches a source root pyproject.toml names, so a test import into lib/ is no false edge', { skip: !hasPython311 && 'python3 3.11 or later is not installed' }, () => {
    const libRepo = join(tmp, 'pylib');
    mkdirSync(libRepo);
    git(libRepo, 'init', '-q');
    put(libRepo, 'pyproject.toml', '[project]\nname = "pkg"\n\n[tool.setuptools.packages.find]\nwhere = ["lib"]\n');
    put(libRepo, 'lib/pkg/__init__.py', '');
    put(libRepo, 'lib/pkg/data.py', 'X = 1\n');
    put(libRepo, 'tests/test_data.py', 'from pkg.data import X\n');
    git(libRepo, 'add', '.');
    git(libRepo, 'commit', '-q', '-m', 'pylib');
    manifest([{ id: 'pylib', url: pathToFileURL(libRepo).href, commit: git(libRepo, 'rev-parse', 'HEAD'), tier: 'routine' }]);
    try {
      const r = corpus('oracles');
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /ok {3}pylib .*checked: python 2; 0 disagreements/);
    } finally {
      manifest([fixture()]);
    }
  });
});

// The roots the Python oracle searches besides the importing file's ancestors: each manifest's directory and its src/, and the source roots the manifests name, read by Python's own tomllib and configparser rather than by Runes' reader.
describe('the Python oracle\'s root list', () => {
  test('holds each manifest directory, its src/, and every source root pyproject.toml and setup.cfg name', { skip: !hasPython311 && 'python3 3.11 or later is not installed' }, () => {
    const repo = mkdtempSync(join(tmp, 'roots-'));
    const files = {
      'pyproject.toml': '[tool.setuptools.packages.find]\nwhere = ["lib"]\n',
      'lib/pkg/__init__.py': '',
      'app/setup.cfg': '[options]\npackage_dir =\n    = code\n',
      'app/code/m.py': '',
      'cfgfind/setup.cfg': '[options.packages.find]\nwhere = py\n',
      'cfgfind/py/m.py': '',
      'rs/pyproject.toml': '[tool.maturin]\npython-source = "python"\n',
      'rs/python/x/__init__.py': '',
      'pdm/pyproject.toml': '[tool.pdm.build]\npackage-dir = "pkgs"\n',
      'pdm/pkgs/y.py': '',
      'hatch/pyproject.toml': '[tool.hatch.build.targets.wheel]\npackages = ["hl/hp"]\n[tool.hatch.build]\nsources = ["hs"]\n',
      'hatch/hl/hp/__init__.py': '',
      'hatch/hs/z.py': '',
      'hatch2/pyproject.toml': '[tool.hatch.build]\nsources = ["x1"]\n[tool.hatch.build.targets.wheel]\nsources = ["x2"]\n',
      'hatch2/x1/yaml.py': '',
      'hatch2/x2/p/__init__.py': '',
      'hatch3/pyproject.toml': '[tool.hatch.build]\nsources = ["x1"]\n[tool.hatch.build.targets.wheel]\nsources = []\n',
      'hatch3/x1/yaml.py': '',
      'poe/pyproject.toml': '[tool.poetry]\npackages = [{ include = "a", from = "pl" }, { include = "b" }]\n',
      'poe/pl/a/__init__.py': '',
      'poe/b/__init__.py': '',
      'setuptools/pyproject.toml': '[tool.setuptools]\npackage-dir = { "" = "sd" }\n',
      'setuptools/sd/q.py': '',
      'web/pyproject.toml': '[project]\nname = "web"\n',
      'web/src/w.py': '',
      'flat/setup.py': 'from setuptools import setup\nsetup()\n',
      'bad/pyproject.toml': 'this is not toml = = \n',
      'escape/pyproject.toml': '[tool.setuptools.packages.find]\nwhere = ["../hatch/hl/hp", "/abs", "gone"]\n',
    };
    for (const [rel, text] of Object.entries(files)) put(repo, rel, text);
    assert.deepEqual(pythonOracleRoots(repo, Object.keys(files)), [
      '', 'app', 'app/code', 'bad', 'cfgfind', 'cfgfind/py', 'escape', 'flat', 'hatch', 'hatch/hl', 'hatch/hs', 'hatch2', 'hatch2/x2', 'hatch3', 'lib', 'pdm', 'pdm/pkgs', 'poe', 'poe/pl', 'rs', 'rs/python', 'setuptools', 'setuptools/sd', 'web', 'web/src',
    ]);
  });
});

describe('stylesheets, components and pages in the corpus', () => {
  let repo;
  before(() => {
    work = join(tmp, 'styles-work');
    mkdirSync(work);
    const dir = join(tmp, 'styles');
    mkdirSync(dir);
    git(dir, 'init', '-q');
    put(dir, 'ui/Card.vue', '<template><div/></template>\n<script setup>\nimport a from "./a.js";\n</script>\n<style lang="scss">\n@use "./part";\n</style>\n<style>\n.a { background: url(./dot.svg) }\n</style>\n');
    put(dir, 'ui/a.js', 'export default 1;\n');
    put(dir, 'ui/_part.scss', 'a { b: c }\n');
    put(dir, 'ui/dot.svg', '<svg/>\n');
    put(dir, 'ui/page.html', '<script type="module" src="./a.js"></script>\n');
    put(dir, 'scss/start.scss', '@use "../lib/deep";\n@import "plain.css";\n');
    put(dir, 'lib/_deep.scss', '@use "pkg-tokens";\n');
    put(dir, 'packages/_pkg-tokens.scss', 'a { b: c }\n');
    put(dir, 'css/site.css', '@import "base.css";\n.a { background: url("dot.svg") }\n.b { src: url(data:text/plain,x) }\n');
    put(dir, 'css/base.css', 'a { b: c }\n');
    put(dir, 'css/dot.svg', '<svg/>\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-q', '-m', 'styles');
    repo = { id: 'styles', url: pathToFileURL(dir).href, commit: git(dir, 'rev-parse', 'HEAD'), tier: 'routine', sass: { starts: ['scss/start.scss'], loadPaths: ['packages'] } };
  });

  test('a component is read as every view it holds, each in its language, and counts as one file; a page is read beside it', () => {
    manifest([repo]);
    const r = corpus('update');
    assert.equal(r.code, 0, r.out);
    const golden = readFileSync(join(work, 'goldens', 'styles.edges'), 'utf8').split('\n').filter((l) => l !== '' && !l.startsWith('#'));
    assert.deepEqual(golden.filter((l) => l.startsWith('ui/')), ['ui/Card.vue:3\tui/a.js', 'ui/Card.vue:6\tui/_part.scss', 'ui/Card.vue:9\tui/dot.svg', 'ui/page.html:1\tui/a.js']);
  });

  test('the Sass oracle reports a load Dart Sass answers through a load path that Runes has no setting for, and the sheet it leads to, and the CSS oracle agrees with every use', () => {
    manifest([repo]);
    const r = corpus('oracles');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /checked: .*sass 5, css 2, page 1; 2 disagreements/);
    assert.match(r.out, /UNEXPLAINED - `styles` `sass:recall-loss` `lib\/_deep\.scss:1` `pkg-tokens` `nothing` `packages\/_pkg-tokens\.scss`/);
    assert.match(r.out, /UNEXPLAINED - `styles` `sass:recall-loss` `scss\/start\.scss:0` `packages\/_pkg-tokens\.scss` `not reached` `loaded`/);
  });
});

describe('pages in the corpus', () => {
  const PAGE = [
    '<base target="_self">',
    '<link rel="stylesheet" href="site.css">',
    '<img src="a.png" srcset="b.png 1x, c.png 2x">',
    '<img src="{{ cover }}">',
    '<script type="importmap">{"imports":{"lib":"./lib.js"}}</script>',
    '<script type="module">',
    'import "lib";',
    'import "./m.js";',
    '</script>',
    '<style>.a { background: url(d.png) }</style>',
    '<noscript><img src="e.png"></noscript>',
    '<svg><image href="f.png"/></svg>',
    '',
  ].join('\n');
  let repo;
  before(() => {
    work = join(tmp, 'pages-work');
    mkdirSync(work);
    const dir = join(tmp, 'pages');
    mkdirSync(dir);
    git(dir, 'init', '-q');
    put(dir, 'web/index.html', PAGE);
    for (const name of ['a.png', 'b.png', 'c.png', 'd.png', 'e.png', 'f.png']) put(dir, `web/${name}`, 'x');
    put(dir, 'web/site.css', 'a { b: c }\n');
    put(dir, 'web/lib.js', 'export default 1;\n');
    put(dir, 'web/m.js', 'export default 2;\n');
    put(dir, 'web/old.html', '<select><img src="a.png"></select>\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-q', '-m', 'pages');
    repo = { id: 'pages', url: pathToFileURL(dir).href, commit: git(dir, 'rev-parse', 'HEAD'), tier: 'routine' };
  });

  test('a page gives the edges of its elements and of its scripts and styles, a golden line for each, paths only', () => {
    manifest([repo]);
    const r = corpus('update');
    assert.equal(r.code, 0, r.out);
    const golden = readFileSync(join(work, 'goldens', 'pages.edges'), 'utf8').split('\n').filter((l) => l !== '' && !l.startsWith('#'));
    assert.deepEqual(golden.filter((l) => l.startsWith('web/index.html:')), [
      'web/index.html:10\tweb/d.png', 'web/index.html:11\tweb/e.png', 'web/index.html:12\tweb/f.png', 'web/index.html:2\tweb/site.css', 'web/index.html:3\tweb/a.png', 'web/index.html:3\tweb/b.png', 'web/index.html:3\tweb/c.png', 'web/index.html:7\tweb/lib.js', 'web/index.html:8\tweb/m.js',
    ]);
  });

  test('the page oracle holds the elements to parse5 both ways and names what it leaves out, and TypeScript judges only a relative path to a whole file name', () => {
    manifest([repo]);
    const r = corpus('oracles');
    assert.match(r.out, /typescript 1 \(left out: of the scripts of pages 1\)/);
    assert.match(r.out, /page 6 \(left out: an address with a sign of a template 1, an import map 1\)/);
    // parse5 drops an <img> inside <select>, which a browser of today and Runes keep: a disagreement, and it fails until it is explained.
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /UNEXPLAINED - `pages` `page:extra-file` `web\/old\.html:1` `web\/a\.png` `an edge` `no element loads it`/);
    writeFileSync(join(work, 'explained.md'), '- `pages` `page:extra-file` `web/old.html:1` `web/a.png` `an edge` `no element loads it`: parse5 drops it\n');
    const explained = corpus('oracles');
    assert.equal(explained.code, 0, explained.out);
  });
});

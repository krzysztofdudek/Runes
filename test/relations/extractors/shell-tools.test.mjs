// The forms of tools: ShellCheck's `source=` line, `load` of bats and `install=` of a PKGBUILD.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { shellUses } from '../../helpers/shell-uses.mjs';

const table = (rows, file) => {
  for (const [code, want] of rows) it(JSON.stringify(code), async () => assert.deepEqual(await shellUses(code, file), want));
};

describe("ShellCheck's line", () => {
  const both = 'script-process lib/x.sh | computed "$X"';
  table([
    ['# shellcheck source=lib/x.sh\n. "$X"', [`2 ${both}`]],
    ['# shellcheck disable=SC1090 source=lib/x.sh # why\n. "$X"', [`2 ${both}`]],
    ['# shellcheck source="lib/x.sh"\n# shellcheck disable=SC1091\n. "$X"', [`3 ${both}`]],
    ["# shellcheck source='lib/x.sh'\n. \"$X\"", [`2 ${both}`]],
    ['# shellcheck disable=SC1090\n# see source=lib/x.sh\n. "$X"', ['3 computed "$X"']],
    ['. "$Y"\n# shellcheck source=lib/x.sh\n. "$X"', ['1 computed "$Y"', `3 ${both}`]],
    ['# shellcheck source=lib/x.sh\n! . "$X"\n# shellcheck source=lib/x.sh\n(. "$X")', [`2 ${both}`, `4 ${both}`]],
    ['if a; then\n  :\n  # shellcheck source=lib/x.sh\nfi; . "$X"', ['4 computed "$X"']],
    ['case a in\n  # shellcheck source=lib/x.sh\n  a) . "$X" ;;\nesac\n{ :\n  # shellcheck source=lib/x.sh\n  . "$X"; }', [`3 ${both}`, `7 ${both}`]],
    ['# shellcheck source=lib/x.sh\r\n. "$X"\r\n', [`2 ${both}`]],
    ['# shellcheck source=lib/x.sh\n[ -f y ] && . "$X"', [`2 ${both}`]],
    ['# shellcheck source=lib/x.sh\nif true; then\n  . "$X"\n  source "$Y"\nfi\n. "$Z"', [`3 ${both}`, '4 script-process lib/x.sh | computed "$Y"', '6 computed "$Z"']],
    ['if a; then\n  # shellcheck source=lib/x.sh\n  . "$X"\nfi', [`3 ${both}`]],
    ['# shellcheck source=lib/x.sh\n. "$(dirname "$0")/y.sh"', ['2 script-file y.sh | script-process lib/x.sh']],
    ['# shellcheck source=lib/x.sh\n. "$(git rev-parse --show-toplevel)/y.sh"', ['2 script-root y.sh | script-process lib/x.sh']],
    ['# shellcheck source=lib/x.sh\nif a; then\n  # shellcheck source=lib/y.sh\n  . "$Y"\n  . "$X"\nfi', ['4 script-process lib/y.sh | computed "$Y"', `5 ${both}`]],
    ['cd sub\n# shellcheck source=lib/x.sh\n. "$X"', ['3 script-process sub/lib/x.sh | computed "$X"']],
    ['# shellcheck disable=SC1090 # source=lib/x.sh\n. "$X"', ['2 computed "$X"']],
    ['# shellcheck source=""\n. ./y.sh', ['2 script-process y.sh']],
    ['# shellcheck source=/dev/null\n. ./y.sh', ['2 script-process y.sh']],
    ['# shellcheck source=lib/x.sh\necho a\n. "$X"', ['3 computed "$X"']],
    ['# shellcheck source=lib/x.sh\n\n. "$X"', ['3 computed "$X"']],
    ['# shellcheck source=lib/x.sh\n\n# more\n. "$X"', ['4 computed "$X"']],
    ['echo a # shellcheck source=lib/x.sh\n. "$X"', ['2 computed "$X"']],
    ['echo "# shellcheck source=lib/x.sh"\n. "$X"', ['2 computed "$X"']],
    ['# shellcheck source=lib/x.sh\n./y.sh', ['2 script-process y.sh']],
    ['source() { :; }\n# shellcheck source=lib/x.sh\nsource "$X"', []],
  ]);
  it('5000 directives in a chain cost a pass, not a square', async () => {
    const uses = await shellUses('# shellcheck source=lib/x.sh\n. "$X"\n'.repeat(5000) + '# shellcheck source=lib/y.sh\n' + 'a && '.repeat(5000) + '. "$X"');
    assert.equal(uses.length, 5001);
    assert.equal(uses.at(-1), '10002 script-process lib/y.sh | computed "$X"');
  });
});

describe('load of bats', () => {
  table([
    ['load ../lib/x', ['1 script-file ../lib/x.bash | script-file ../lib/x']],
    ['load x', ['1 script-file x.bash | script-file x']],
    ['cd sub\nload x', ['2 script-file x.bash | script-file x']],
    ['load "$BATS_TEST_DIRNAME/../x.sh"', ['1 script-file ../x.sh.bash | script-file ../x.sh']],
    ['load /opt/x', ['1 script-process /opt/x.bash | script-process /opt/x']],
    ['load "$f"', ['1 computed "$f"']],
    ['load a/', ['1 script-file a/']],
    ['load', []],
    ['load() { :; }\nload x', []],
    ['\\load x\n"load" y', ['1 script-file x.bash | script-file x', '2 script-file y.bash | script-file y']],
    ['@test "t" {\n  load x\n  run load y\n}', ['2 script-file x.bash | script-file x', '3 script-file y.bash | script-file y']],
    // The tree has the first command of a test on one line as arguments of `@test`.
    ['@test "t" { load a; }\nload b', ['1 script-file a.bash | script-file a', '2 script-file b.bash | script-file b']],
    ['@test "t" { load a; run ./y.sh; }', ['1 script-file a.bash | script-file a', '1 script-process y.sh']],
    ['@test "$(./n.sh)" { . "$(./m.sh)/x.sh" >"$(./o.sh)"; }', ['1 script-process n.sh', '1 script-process m.sh', '1 script-process o.sh', '1 computed "$(./m.sh)/x.sh"']],
    ['@test "t" { D=a; load b; }\n@test "t" { cd ..; load b; ./y.sh; }', ['1 script-file b.bash | script-file b', '2 script-file b.bash | script-file b', '2 computed ./y.sh']],
    ['@test "t" { a/b=1; }\n@test "t { u" { ./x.sh { }; }\n@test "t" { }', []],
    ['sudo load x\ncommand load x\nbuiltin load x', []],
  ], 'app/a.bats');
  describe('in a helper', () => {
    table([
      ['load ../lib/x', ['1 script-part lib/x.bash | script-part lib/x']],
      ['load x', ['1 computed x']],
    ], 'app/helper.bash');
  });
  describe('in setup_suite.bash', () => {
    table([['load x', ['1 script-file x.bash | script-file x']]], 'app/setup_suite.bash');
  });
  describe('in no other file', () => {
    table([['load x', []]], 'app/a.zsh');
  });
});

describe('install= of a PKGBUILD', () => {
  table([
    ['install=x.install', ['1 script-file x.install']],
    ['pkgname=p\ninstall=$pkgname.install', ['2 script-file p.install']],
    ['pkgname=p\ninstall="${pkgname}.install"', ['2 script-file p.install']],
    ['install="$startdir/x.install"', ['1 computed "$startdir/x.install"']],
    ['package_a() {\n  install=a.install\n}', ['2 script-file a.install']],
    ['cd x\ninstall=a.install', ['2 script-file a.install']],
    ['install=\ninstall=()\nsource=(x.patch)\nchangelog=x.log\nother=x.install', []],
    ['install=x make', []],
  ], 'app/PKGBUILD');
  describe('in a path of Windows', () => {
    table([['install=x.install', ['1 script-file x.install']]], 'app\\PKGBUILD');
  });
  describe('by the name alone', () => {
    table([['install=x.install', []]], 'app/APKBUILD');
  });
});

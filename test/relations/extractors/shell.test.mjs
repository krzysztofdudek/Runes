// The walk of a script: the folder after each form of `cd`, the values a function and a test of bats read, the files an editor shows differently from tree-sitter, and inputs that are long or deep.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as TreeSitter from 'web-tree-sitter';
import { walkShellScript } from '../../../dist/relations/extractors/shell.mjs';
import { withParsedFile } from '../../helpers/tree-sitter.mjs';
import { dots, shellCommands } from '../../helpers/shell.mjs';

const lines = (...l) => l.join('\n');

/** Each row: a name, a script whose last line is `. ./y.sh`, and what that line says. */
const HERE = 'script-process y.sh';
const UNKNOWN = 'computed ./y.sh';
const ABOVE = 'script-process ../y.sh';
const moves = [
  ['no cd', [], HERE],
  ['cd ..', ['cd ..'], ABOVE],
  ['cd twice up', ['cd ..', 'cd ..'], 'script-process ../../y.sh'],
  ['cd down and up', ['cd a', 'cd ..'], HERE],
  ['cd a folder', ['cd a'], 'script-process a/y.sh'],
  ['cd --', ['cd -- a'], 'script-process a/y.sh'],
  ['cd -P', ['cd -P a'], 'script-process a/y.sh'],
  ['cd ""', ['cd ""'], HERE],
  ['cd alone', ['cd'], 'script-process ~/y.sh'],
  ['cd /tmp', ['cd /tmp'], 'script-process /tmp/y.sh'],
  ['cd ~/a', ['cd ~/a'], 'script-process ~/a/y.sh'],
  ['cd to the script', ['cd "$(dirname "$0")"'], 'script-file y.sh'],
  ['cd above the script', ['cd "$(dirname "$0")/.."'], 'script-file ../y.sh'],
  ['cd ${0%/*}', ['cd "${0%/*}"'], 'script-file y.sh'],
  ['cd -', ['cd a', 'cd -'], UNKNOWN],
  ['cd to an unknown', ['cd "$X"'], UNKNOWN],
  ['cd to a program', ['cd "$(mktemp -d)"'], UNKNOWN],
  ['cd with two arguments', ['cd a b'], UNKNOWN],
  ['cd with a glob', ['cd a*'], UNKNOWN],
  ['builtin cd', ['builtin cd ..'], ABOVE],
  ['command cd', ['command cd ..'], ABOVE],
  ['cd then || exit', ['cd a || exit'], 'script-process a/y.sh'],
  ['cd then || exit 1 and &&', ['cd a || exit 1 && cd b'], 'script-process a/b/y.sh'],
  ['mkdir && cd', ['mkdir -p x && cd x'], 'script-process x/y.sh'],
  ['echo && cd', ['echo x && cd x'], 'script-process x/y.sh'],
  ['assignment && cd', ['D=1 && cd x'], 'script-process x/y.sh'],
  ['cd && cd', ['cd a && cd b'], 'script-process a/b/y.sh'],
  ['test && cd', ['[ -d t ] && cd ..'], UNKNOWN],
  ['[[ ]] && cd', ['[[ -d t ]] && cd ..'], UNKNOWN],
  ['grep && cd', ['grep -q x f && cd ..'], UNKNOWN],
  ['|| cd', ['x || cd ..'], UNKNOWN],
  ['cd || cd', ['cd a || cd b'], UNKNOWN],
  ['a cd that may fail and go on', ['cd a || true'], UNKNOWN],
  ['cd || a message', ['cd a || echo no'], UNKNOWN],
  ['cd || braces that leave', ['cd a || { echo no; exit 1; }'], 'script-process a/y.sh'],
  ['cd || a function that exits', ['die() { echo "$*" >&2; exit 1; }', 'cd a || die "no a"'], 'script-process a/y.sh'],
  ['cd || a function that exits in a group', ['die() { { echo "$*"; exit 1; } >&2; }', 'cd a || die no >&2'], 'script-process a/y.sh'],
  ['cd || a function that exits by another', ['die() { bye 1; }', 'bye() { exit "$1"; }', 'cd a || die'], 'script-process a/y.sh'],
  ['cd || a function that exits in each arm', ['die() { if x; then exit 1; elif y; then exit 2; else bye; fi; }', 'bye() { exit; }', 'cd a || die'], 'script-process a/y.sh'],
  ['cd || a function that exits and a comment', ['die() {', 'exit 1', '# the end', '}', 'cd a || die'], 'script-process a/y.sh'],
  ['cd || braces that call it', ['die() { exit 1; }', 'cd a || { echo no; die; }'], 'script-process a/y.sh'],
  ['cd || a function of another file', ['cd a || die no'], UNKNOWN],
  ['cd || a function that may return', ['die() { [ -n "$1" ] || return; exit 1; }', 'cd a || die no'], UNKNOWN],
  ['cd || a function without else', ['die() { if x; then exit 1; fi; }', 'cd a || die'], UNKNOWN],
  ['cd || a function with an arm that goes on', ['die() { if x; then exit 1; else echo; fi; }', 'cd a || die'], UNKNOWN],
  ['cd || a function with an elif that goes on', ['die() { if x; then exit 1; elif y; then :; else exit 1; fi; }', 'cd a || die'], UNKNOWN],
  ['cd || a function in brackets', ['die() ( exit 1 )', 'cd a || die'], UNKNOWN],
  ['cd || a function that exits in brackets', ['die() { ( exit 1 ); }', 'cd a || die'], UNKNOWN],
  ['cd || a function that exits in a pipe', ['die() { echo | exit 1; }', 'cd a || die'], UNKNOWN],
  ['cd || a function that sends the exit off', ['die() { exit 1 & }', 'cd a || die'], UNKNOWN],
  ['cd || a function defined below', ['cd a || die', 'die() { exit 1; }'], UNKNOWN],
  ['cd || a function defined in a branch', ['if x; then die() { exit 1; }; fi', 'cd a || die'], UNKNOWN],
  ['cd || a function defined again', ['die() { exit 1; }', 'die() { :; }', 'cd a || die'], UNKNOWN],
  ['cd || a function defined again, the other way round', ['die() { :; }', 'die() { exit 1; }', 'cd a || die'], UNKNOWN],
  ['cd || a function that only calls itself', ['die() { die; }', 'cd a || die'], UNKNOWN],
  ['cd || a function in brackets on the right', ['die() { exit 1; }', 'cd a || (die)'], UNKNOWN],
  ['eval of a variable that moves', ["c='cd ..'", 'eval "$c"'], UNKNOWN],
  ['cd in if', ['if x; then cd ..; fi'], UNKNOWN],
  ['cd in the condition', ['if ! cd a; then exit; fi'], UNKNOWN],
  ['cd in case', ['case $x in a) cd ..;; esac'], UNKNOWN],
  ['cd in for', ['for i in 1; do cd ..; done'], UNKNOWN],
  ['cd in while', ['while x; do cd ..; done'], UNKNOWN],
  ['cd in until', ['until x; do cd ..; done'], UNKNOWN],
  ['! cd', ['! cd ..'], UNKNOWN],
  ['cd in brackets', ['(cd ..)'], HERE],
  ['cd in braces', ['{ cd ..; }'], ABOVE],
  ['cd in a substitution', ['x=$(cd .. && pwd)'], HERE],
  ['cd in a pipe', ['cd .. | cat'], HERE],
  ['cd in the background', ['cd .. &'], HERE],
  ['cd before time', ['time cd ..'], ABOVE],
  ['pushd', ['pushd a'], 'script-process a/y.sh'],
  ['pushd popd', ['pushd "$X" >/dev/null', 'make', 'popd'], HERE],
  ['pushd pushd popd', ['pushd a', 'pushd b', 'popd'], 'script-process a/y.sh'],
  ['popd alone', ['popd'], HERE],
  ['pushd swaps', ['pushd a', 'pushd'], HERE],
  ['pushd +1', ['pushd a', 'pushd +1'], UNKNOWN],
  ['popd after a branch', ['if x; then pushd a; fi', 'popd'], UNKNOWN],
  ['eval cd', ['eval "cd .."'], UNKNOWN],
  ['eval of nothing that moves', ['eval "echo x"'], HERE],
  ['CDPATH set', ['CDPATH=/x', 'cd a'], UNKNOWN],
  ['CDPATH set and ./', ['CDPATH=/x', 'cd ./a'], 'script-process a/y.sh'],
  ['CDPATH emptied', ['CDPATH= cd a'], 'script-process a/y.sh'],
  ['a function that calls cd', ['f() { cd ..; }', 'f'], HERE],
  ['cd up from a folder at home', ['cd ~/a', 'cd ..'], 'script-process ~/y.sh'],
  ['CDPATH empty', ['CDPATH=', 'cd a'], 'script-process a/y.sh'],
  ['CDPATH set and a full path', ['CDPATH=/x', 'cd /w'], 'script-process /w/y.sh'],
  ['CDPATH set and ..', ['CDPATH=/x', 'cd ..'], ABOVE],
  ['CDPATH set and an unknown start', ['CDPATH=/x', 'cd "$X/t"'], 'script-part t/y.sh'],
  ['CDPATH emptied for one cd', ['CDPATH=/x', 'CDPATH= cd a'], 'script-process a/y.sh'],
  ['CDPATH unknown for one cd', ['CDPATH=/x', 'CDPATH=$X cd a'], UNKNOWN],
  ['CDPATH set and another name emptied', ['CDPATH=/x', 'D= cd a'], UNKNOWN],
  ['CDPATH emptied for one cd by another folder', ['CDPATH=/x', 'CDPATH=/z cd a'], UNKNOWN],
  ['CDPATH of an unknown value', ['CDPATH=$X', 'cd a'], UNKNOWN],
  ['echo || a test && cd', ['echo || x && cd a'], UNKNOWN],
  ['cd +1', ['cd +1'], UNKNOWN],
  ['pushd alone', ['pushd'], HERE],
  ['pushd with two folders', ['pushd a b'], UNKNOWN],
  ['pushd -n', ['pushd -n a'], UNKNOWN],
  ['popd twice', ['pushd a', 'pushd b', 'popd', 'popd'], HERE],
  ['popd -n', ['pushd a', 'popd -n'], UNKNOWN],
  ['popd +1', ['pushd a', 'popd +1'], UNKNOWN],
  ['popd after an unknown move', ['pushd a', 'eval "pushd b"', 'popd'], UNKNOWN],
  ['pushd after an unknown move', ['pushd a', 'eval "pushd b"', 'pushd'], UNKNOWN],
  ['popd to an unknown folder', ['pushd a', 'eval "pushd b"', 'pushd c', 'popd'], UNKNOWN],
  ['popd after a pushd behind a test', ['x && pushd a', 'popd'], UNKNOWN],
  ['popd in a loop with a pushd', ['pushd a', 'for i in 1 2; do popd', '. ./y.sh', 'pushd b; done', 'cd "$X"'], UNKNOWN],
  ['cd in a loop with (( ))', ['for ((i=0; i<2; i++)); do cd ..; done'], UNKNOWN],
  ['shopt of another option', ['shopt -s nullglob', 'true | cd a'], HERE],
  ['the word lastpipe elsewhere', ['echo lastpipe', 'true | cd a'], HERE],
  ['a || that moves nothing', ['cd a', 'x || true'], 'script-process a/y.sh'],
  ['a test || exit && cd', ['x || exit && cd a'], UNKNOWN],
  ['true && a test && cd', ['true && x && cd a'], UNKNOWN],
  ['a test && true && cd', ['x && true && cd a'], UNKNOWN],
  ['declare && cd', ['declare A=1 && cd a'], UNKNOWN],
  ['cd || return', ['cd a || return'], 'script-process a/y.sh'],
  ['cd || continue', ['cd a || continue'], 'script-process a/y.sh'],
  ['cd || break', ['cd a || break'], 'script-process a/y.sh'],
  ...['cd a && cd ..', 'pwd', 'export A=1', 'export A', 'source ./z', '. ./z', 'echo x', 'printf x', 'true', ':', 'mkdir x', 'popd'].map((c) => [`${c} && cd`, [`${c} && cd a`], 'script-process a/y.sh']),
  ['pushd && cd', ['pushd b && cd a'], 'script-process b/a/y.sh'],
  ['cd || a function that ends in one of the file and one that is not in it', ['die() { if x; then bye; else gone; fi; }', 'bye() { exit; }', 'cd a || die'], UNKNOWN],
  ['cd || a function whose first arm goes on', ['die() { if x; then :; else exit 1; fi; }', 'cd a || die'], UNKNOWN],
  ['cd || the first of two that end in the same', ['die() { bye; }', 'err() { bye; }', 'bye() { exit; }', 'cd a || die'], 'script-process a/y.sh'],
  ['cd || the second of two that end in the same', ['die() { bye; }', 'err() { bye; }', 'bye() { exit; }', 'cd a || err'], 'script-process a/y.sh'],
  ['a function named cd that calls itself', ['cd() { cd "$1"; }', 'cd a'], UNKNOWN],
  ['a function of another name that hands cd on', ['f() { builtin cd "$@"; }', 'cd() { :; }', 'cd a'], UNKNOWN],
  ['cd $D of an empty name', ['D=', 'cd $D'], 'script-process ~/y.sh'],
  ['cd "$D" of an empty name', ['D=', 'cd "$D"'], HERE],
  ['cd after HOME=', ['HOME=/w', 'cd'], 'script-process /w/y.sh'],
  ['cd in ${ }', ['x=${ cd a; }'], 'script-process a/y.sh'],
  ['a function named cd', ['cd() { :; }', 'cd a'], UNKNOWN],
  ['a function named cd that goes elsewhere', ['cd() { builtin cd /w; }', 'cd a'], UNKNOWN],
  ['a function named cd and builtin cd', ['cd() { :; }', 'builtin cd a'], 'script-process a/y.sh'],
  ['a function named cd that hands it on', ['cd() { builtin cd "$@" && ls; }', 'cd a'], 'script-process a/y.sh'],
  ['functions that silence pushd and popd', ['pushd() { command pushd "$1" >/dev/null; }', 'popd() { command popd >/dev/null; }', 'pushd a', 'pushd b', 'popd'], 'script-process a/y.sh'],
  ['cd in a stretch the reader could not take apart', ['cd a', 'a ) cd b'], 'script-part b/y.sh'],
  ['trap', ["trap 'cd /' EXIT"], HERE],
  ['bash -c', ["bash -c 'cd /'"], HERE],
];

describe('the folder after each form of cd', () => {
  for (const [name, above, expected] of moves) {
    it(name, async () => {
      const got = await dots(lines(...above, '. ./y.sh'));
      assert.deepEqual(got.slice(-1), [`${above.length + 1} ${expected}`]);
    });
  }
});

describe('what each side of a condition sees', () => {
  const rows = [
    ['cd a || . ./y.sh', ['1 computed ./y.sh']],
    ['cd a || { . ./y.sh; exit; }\n. ./z.sh', ['1 computed ./y.sh', '2 script-process a/z.sh']],
    ['cd a || { cd b; . ./y.sh; }', ['1 script-part b/y.sh']],
    ['cd a\nx || . ./y.sh', ['2 script-process a/y.sh']],
    ['if cd a; then . ./x.sh; else . ./y.sh; fi', ['1 script-process a/x.sh', '1 computed ./y.sh']],
    ['if cd a; then :; elif . ./x.sh; then . ./y.sh; fi', ['1 computed ./x.sh', '1 computed ./y.sh']],
    ['if x; then . ./x.sh; else . ./y.sh; fi', ['1 script-process x.sh', '1 script-process y.sh']],
    ['if x; then :; elif cd a; then . ./y.sh; fi', ['1 script-process a/y.sh']],
    ['if x; then :; elif . ./x.sh; then . ./y.sh; else . ./z.sh; fi', ['1 script-process x.sh', '1 script-process y.sh', '1 script-process z.sh']],
    ['case x in a) . ./x.sh;; b) cd a; . ./y.sh;; esac', ['1 script-process x.sh', '1 script-process a/y.sh']],
    ['D=lib\ncase x in a) D=b;& b) . "$D/s/x.sh";; esac', ['2 script-part s/x.sh']],
    ['D=lib\ncase x in a) D=b;;& b) . "$D/s/x.sh";; esac', ['2 script-part s/x.sh']],
    ['(. ./x.sh)', ['1 script-process x.sh']],
    ['coproc { . ./x.sh; }', ['1 script-process x.sh']],
    ['cat <(cd a; . ./x.sh)\n. ./y.sh', ['1 script-process a/x.sh', '2 script-process y.sh']],
    ['f() { :; } >"$(. ./x.sh)"', ['1 script-process x.sh']],
    ['D=lib\nfor i in 1 2; do . "$D/x.sh"; done\nD=b', ['2 script-process lib/x.sh']],
    ['D=lib\nfor i in 1 2; do . "$D/s/x.sh"; eval "D=b"; done', ['2 script-part s/x.sh']],
    ['D=lib\nfor i in 1 2; do . "$D/s/x.sh"; D=b :; done', ['2 script-part s/x.sh']],
    ['D=lib\nfor i in 1 2; do . "$D/s/x.sh"; D=b export E; done', ['2 script-part s/x.sh']],
    ['pushd a\nfor i in 1 2; do popd; . ./x.sh; pushd b; done', ['2 computed ./x.sh']],
  ];
  for (const [code, expected] of rows) it(code, async () => assert.deepEqual(await dots(code), expected));
});

describe('loops', () => {
  it('a name that a loop gives a value is unknown from the start of the loop', async () => {
    assert.deepEqual(await dots('D=$(dirname "$0")\nfor i in 1 2; do . "$D/x.sh"; D=$D/..; done'), ['2 computed "$D/x.sh"']);
  });
  it('and known after the value the loop gives it', async () => {
    assert.deepEqual(await dots('for i in 1 2; do D=$(dirname "$0"); . "$D/x.sh"; done'), ['1 script-file x.sh']);
  });
  it('the folder is unknown in a loop that moves it', async () => {
    assert.deepEqual(await dots('for i in 1 2; do . ./y.sh; cd ..; done'), ['1 computed ./y.sh']);
    assert.deepEqual(await dots('while x; do for i in 1; do . ./y.sh; done; cd ..; done'), ['1 computed ./y.sh']);
  });
  it('and known in a loop that leaves it alone', async () => {
    assert.deepEqual(await dots('cd a\nfor i in 1 2; do . ./y.sh; done'), ['2 script-process a/y.sh']);
  });
});

describe('functions and tests of bats', () => {
  it('a function reads the value the top level gives once', async () => {
    assert.deepEqual(await dots('f() { . "$D/x.sh"; }\nD=$(dirname "$0")\nf'), ['1 script-file x.sh']);
  });
  it('not one of several values', async () => {
    assert.deepEqual(await dots('D=$(dirname "$0")\nf() { . "$D/x.sh"; }\nf\nD=$D/..\nf'), ['2 computed "$D/x.sh"']);
  });
  it('not one a branch gives', async () => {
    assert.deepEqual(await dots('x && D=$(dirname "$0")\nf() { . "$D/x.sh"; }'), ['2 computed "$D/x.sh"']);
  });
  it('then its own, and local ones stay local', async () => {
    assert.deepEqual(await dots('R=$(dirname "$0")\nf() { local t="$R/x.sh"; . "$t"; }\ng() { local t="$R/y.sh"; . "$t"; }'), ['2 script-file x.sh', '3 script-file y.sh']);
  });
  it('a name a function sets without local is unknown everywhere else', async () => {
    assert.deepEqual(await dots('f() { D=$(dirname "$0"); . "$D/x.sh"; }\ng() { . "$D/x.sh"; }\n. "$D/x.sh"'), ['1 script-file x.sh', '2 computed "$D/x.sh"', '3 computed "$D/x.sh"']);
  });
  it('a name that is local elsewhere may be the one of a caller', async () => {
    assert.deepEqual(await dots('D=lib\nf() { local D=x; g; }\ng() { . "$D/s/x.sh"; }'), ['3 script-part s/x.sh']);
  });
  it('a function starts in the folder of the start, unless the top level moves it', async () => {
    assert.deepEqual(await dots('f() { . ./y.sh; }\n(cd ..)\nf'), ['1 script-process y.sh']);
    assert.deepEqual(await dots('f() { . ./y.sh; }\ncd "$(dirname "$0")/.."\nf'), ['1 computed ./y.sh']);
  });
  it('no call may find the folder moved', async () => {
    const start = ['1 script-process y.sh'];
    const unknown = ['1 computed ./y.sh'];
    for (const [rest, expected] of [
      ['(cd a; f)', unknown],
      ['x=$(cd a; f)', unknown],
      ['(cd a; run f)', unknown],
      ['g() { cd a; f; }', unknown],
      ['g() { cd a; h; }\nh() { f; }', unknown],
      ['g() { for i in 1 2; do f; cd a; done; }', unknown],
      ['g() { while x; do while x; do f; done; cd a; done; }', unknown],
      ['g() { pushd a; f; popd; }', unknown],
      ['g() { eval "cd a"; f; }', unknown],
      ['g() { popd; f; }', unknown],
      ['(x)\ncd a', unknown],
      ['if x; then :; fi\ncd a', unknown],
      ['g() { while x; do f; while x; do cd a; done; done; }', unknown],
      ['f() { :; }\n(cd a; f)', unknown],
      ['cd a', unknown],
      ['(chdir a; f)', start],
      ['(cd a); f', start],
      ['g() { f; cd a; }', start],
      ['g() { (cd a); f; }', start],
      ['g() { cd a | cat; f; }', start],
      ['g() { cd a; }\nh() { f; }', start],
      ['g() { for i in 1 2; do (cd a); f; done; }', start],
      ['g() { for i in 1 2; do cd a; done | cat; f; }', start],
    ])
      assert.deepEqual(await dots(`f() { . ./y.sh; }\n${rest}`), expected, rest);
  });
  it('nor in zsh and ksh, where the last stage of a pipe and chdir move it', async () => {
    const f = 'f() { . ./y.sh; }\n';
    for (const file of ['app/a.zsh', 'app/a.ksh']) {
      assert.deepEqual(await dots(`${f}g() { true | cd a; f; }`, file), ['1 computed ./y.sh']);
      assert.deepEqual(await dots(`${f}g() { cd a | true; f; }`, file), ['1 script-process y.sh']);
    }
    assert.deepEqual(await dots(`${f}(chdir a; f)`, 'app/a.zsh'), ['1 computed ./y.sh']);
    assert.deepEqual(await dots(`shopt -s lastpipe\n${f}g() { true | cd a; f; }`), ['2 computed ./y.sh']);
    assert.deepEqual(await dots(`${f}g() { true | cd a; f; }`), ['1 script-process y.sh']);
  });
  it('the body of each definition counts', async () => {
    assert.deepEqual(await dots('f() { :; }\nf() { g; }\ng() { . ./y.sh; }\n(cd a; f)'), ['3 computed ./y.sh']);
  });
  it('a function of the file defined below ends another function too', async () => {
    assert.deepEqual(await dots('f() { cd a || die; . ./y.sh; }\ndie() { exit 1; }'), ['1 script-process a/y.sh']);
    assert.deepEqual(await dots('f() { cd a || gone; . ./y.sh; }'), ['1 computed ./y.sh']);
  });
  it('several values of the top level, or one in a text or in front of a command', async () => {
    const f = 'f() { . "$D/s/x.sh"; }\n';
    assert.deepEqual(await dots(`D=a\nD=b\n${f}f`), ['3 script-part s/x.sh']);
    assert.deepEqual(await dots(`D=a\nD=b :\n${f}f`), ['3 script-part s/x.sh']);
    assert.deepEqual(await dots(`D=a\nD=b export E\n${f}f`), ['3 script-part s/x.sh']);
    assert.deepEqual(await dots(`D=a\n${f}case x { (x) D=b;; }`, 'app/a.zsh'), ['2 script-part s/x.sh']);
    assert.deepEqual(await dots(`D=a\n${f}g() { local "D=b"; f; }`), ['2 script-part s/x.sh']);
  });
  it('what stands below a test of bats belongs to the file again', async () => {
    assert.deepEqual(await dots('@test "a" {\n  :\n}\nD=lib\nf() { . "$D/x.sh"; }', 'app/a.bats'), ['5 script-process lib/x.sh']);
  });
  it('a value the top level gives after the first call is not known', async () => {
    assert.deepEqual(await dots('f() { . "$D/x.sh"; }\nf\nD=lib'), ['1 computed "$D/x.sh"']);
    assert.deepEqual(await dots('f() { . "$D/x.sh"; }\ng() { f; }\ng\nD=lib'), ['1 computed "$D/x.sh"']);
    assert.deepEqual(await dots('f() { . "$D/x.sh"; }\ng() { :; }\ng\nD=lib\nf'), ['1 script-process lib/x.sh']);
  });
  it('nor one that stands in front of a call, or that a test of bats sets', async () => {
    assert.deepEqual(await dots('D=lib\nf() { . "$D/x.sh"; }\nD=b f'), ['2 computed "$D/x.sh"']);
    assert.deepEqual(await dots('D=lib\nf() { . "$D/x.sh"; }\nD=b run f'), ['2 computed "$D/x.sh"']);
    assert.deepEqual(await dots('D=lib\nf() { . "$D/x.sh"; }\nD=b g'), ['2 script-process lib/x.sh']);
    assert.deepEqual(await dots('D=lib\nf() { . "$D/x.sh"; }\n@test "a" {\n  D=b\n  f\n}', 'app/a.bats'), ['2 computed "$D/x.sh"']);
  });
  it('a name that several functions set holds until one of them may be called', async () => {
    const g = 'g() { D=b; }\n';
    assert.deepEqual(await dots(`${g}f() { D=lib; g; . "$D/x.sh"; }`), ['2 computed "$D/x.sh"']);
    assert.deepEqual(await dots(`${g}h() { g; }\nf() { D=lib; h; . "$D/x.sh"; }`), ['3 computed "$D/x.sh"']);
    assert.deepEqual(await dots(`${g}f() { local D=lib; g; . "$D/x.sh"; }`), ['2 computed "$D/x.sh"']);
    assert.deepEqual(await dots(`${g}f() { D=lib; for i in 1; do . "$D/x.sh"; g; done; }`), ['2 computed "$D/x.sh"']);
    assert.deepEqual(await dots(`${g}f() { D=lib; . "$D/x.sh"; g; }`), ['2 script-process lib/x.sh']);
    assert.deepEqual(await dots(`${g}f() { D=lib; (g); x=$(g); . "$D/x.sh"; }`), ['2 script-process lib/x.sh']);
    assert.deepEqual(await dots(`${g}log() { local m=1; }\nf() { D=lib; log; . "$D/x.sh"; }`), ['3 script-process lib/x.sh']);
    assert.deepEqual(await dots('g() { E=b; }\nf() { D=lib; g; . "$D/x.sh"; }'), ['2 script-process lib/x.sh']);
  });
  it('a computed name reaches what functions read', async () => {
    assert.deepEqual(await dots('D=lib\nread "$v"\nf() { . "$D/x.sh"; }'), ['3 computed "$D/x.sh"']);
    assert.deepEqual(await dots('D=lib\nf() { read "$1"; . "$D/x.sh"; }'), ['2 computed "$D/x.sh"']);
  });
  it('bats reads a file that moves the folder again from where it ended', async () => {
    assert.deepEqual(await dots('. ./w.sh\ncd a\n. ./x.sh\ncd "$BATS_TEST_DIRNAME"\n. ./y.sh', 'app/a.bats'), ['1 computed ./w.sh', '3 script-part a/x.sh', '5 script-file y.sh']);
    assert.deepEqual(await dots('(cd a)\n. ./w.sh', 'app/a.bats'), ['2 script-process w.sh']);
    assert.deepEqual(await dots('. ./w.sh\ncd a', 'app/a.bash'), ['1 script-process w.sh']);
  });
  it('a function without a name in zsh', async () => {
    assert.deepEqual(await dots('D=a\n() { local D=b; . "$D/s/x.zsh"; . "${0:h}/y.zsh"; }\n. "$D/s/x.zsh"\n. "${0:h}/y.zsh"', 'app/a.zsh'), ['2 script-process b/s/x.zsh', '2 computed "${0:h}/y.zsh"', '3 script-part s/x.zsh', '4 script-file y.zsh']);
    assert.deepEqual(await dots('[[ a ]] && () { . "${0:h}/y.zsh"; }', 'app/a.zsh'), ['1 computed "${0:h}/y.zsh"']);
  });
  it('the last stage of a pipe in zsh and ksh is a branch, in bash a process', async () => {
    assert.deepEqual(await dots('true | cd a\n. ./y.sh', 'app/a.zsh'), ['2 computed ./y.sh']);
    assert.deepEqual(await dots('true | cd a\n. ./y.sh', 'app/a.ksh'), ['2 computed ./y.sh']);
    assert.deepEqual(await dots('cd a | true\n. ./y.sh', 'app/a.zsh'), ['2 script-process y.sh']);
    assert.deepEqual(await dots('true | cd a\n. ./y.sh'), ['2 script-process y.sh']);
  });
  it('what cd and pushd do in zsh', async () => {
    assert.deepEqual(await dots('command cd a\n. ./x\nbuiltin cd a\n. ./x\nchdir b\n. ./x\npushd c\npushd\npopd\n. ./x', 'app/a.zsh'), ['2 script-process x', '4 script-process a/x', '6 script-process a/b/x', '10 script-process a/b/c/x']);
    assert.deepEqual(await dots('pushd\n. ./x\npopd\n. ./x', 'app/a.zsh'), ['2 script-process ~/x', '4 script-process x']);
    assert.deepEqual(await dots('chdir b\n. ./x'), ['2 script-process x']);
  });
  it('ksh: $0 in a function, and names of a function written without its word', async () => {
    assert.deepEqual(await dots('function f { . "$(dirname "$0")/x"; }', 'app/a.ksh'), ['1 computed "$(dirname "$0")/x"']);
    assert.deepEqual(await dots('D=a\nf() { typeset D=b; }\n. "$D/s/x"', 'app/a.ksh'), ['3 script-part s/x']);
    assert.deepEqual(await dots('D=a\nfunction f { typeset D=b; }\n. "$D/s/x"', 'app/a.ksh'), ['3 script-process a/s/x']);
    assert.deepEqual(await dots('D=a\nf() { :; }\nD=b f\n. "$D/s/x"', 'app/a.ksh'), ['4 script-part s/x']);
    assert.deepEqual(await dots('D=a\nD=b cmd\n. "$D/s/x"', 'app/a.ksh'), ['3 script-process a/s/x']);
  });
  it('a function in zsh does not know $0', async () => {
    assert.deepEqual(await dots('f() { . "${0:h}/x.zsh"; }', 'app/a.zsh'), ['1 computed "${0:h}/x.zsh"']);
  });
  it('each test of bats is a process of its own', async () => {
    const code = lines('D=$BATS_TEST_DIRNAME', '@test "a" {', '  cd ..', '  D=x', '}', '@test "b" {', '  . ./y.sh', '  . "$D/x.sh"', '}', '. ./z.sh');
    assert.deepEqual(await dots(code, 'app/a.bats'), ['7 script-process y.sh', '8 script-file x.sh', '10 script-process z.sh']);
  });
  it('what a test sets is read inside it', async () => {
    assert.deepEqual(await dots('@test "a" {\n  cd sub\n  . ./y.sh\n}', 'app/a.bats'), ['3 script-process sub/y.sh']);
  });
  it('the folder a test counts from', async () => {
    const known = await shellCommands('load x', 'app/a.bats');
    assert.equal(known[0].testFolder.base, 'script');
    const helper = await shellCommands('load x', 'app/h.bash');
    assert.equal(helper[0].testFolder.base, 'unknown');
  });
});

describe('what the walk hands over', () => {
  it('an expansion that gives nothing is no word, unless it stands in quotes', async () => {
    const got = await shellCommands('S=\n$S ./x $S a\n"$S" b "$S"\n$U c');
    assert.deepEqual(got.slice(1).map((c) => c.words), [['./x', 'a'], ['"$S"', 'b', '"$S"'], ['$U', 'c']]);
  });
  it('every command, with its name, assignments and the functions of the file', async () => {
    const got = await shellCommands('f() { :; }\na=1 b=2\nX=1 cmd y >z\nif [ -f x ]; then echo "$(g)"; fi\ncat <<E\n$(h)\nE\ncat <<\'E\'\n$(i)\nE\n');
    assert.deepEqual(got.map((c) => c.name ?? c.assignments.join(',')).sort(), [':', '[', 'a,b', 'cat', 'cat', 'cmd', 'echo', 'g', 'h'].sort());
    assert.deepEqual(got[0].functions, ['f']);
    assert.deepEqual(got.find((c) => c.name === 'cmd').assignments, ['X']);
  });
  it('the value of an assignment of a command, as install= of a PKGBUILD needs it', async () => {
    const [command] = await shellCommands('install=a.install', 'app/PKGBUILD');
    assert.equal(command.command.assignments[0].word.value.text, 'a.install');
  });
});

describe('the text as an editor and a shell see it', () => {
  it('a line that ends in \\ inside a word', async () => {
    assert.deepEqual(await dots('. li\\\nb/x.sh'), ['1 script-process lib/x.sh']);
    assert.deepEqual(await dots('. "$(dirname \\\n"$0")/x.sh"'), ['1 script-file x.sh']);
    assert.deepEqual(await dots('. "li\\\r\nb/x.sh"'), ['1 script-process lib/x.sh']);
  });
  it('the \\r of a CRLF file is no part of the path', async () => {
    const code = '. "a.sh"\r\ncd "d"\r\nX="v"\r\n. $X\r\n. ./b\r\n. "$(dirname "$0")/c"\r\n';
    assert.deepEqual(await dots(code), ['1 script-process a.sh', '4 script-process d/v', '5 script-process d/b', '6 script-file c']);
  });
  it('a byte order mark', async () => {
    assert.deepEqual(await dots('﻿. ./a'), ['1 script-process a']);
  });
  it('a lone CR inside a string ends a line', async () => {
    assert.deepEqual(await dots('x="a\rb"\n. ./y.sh'), ['3 script-process y.sh']);
  });
  it('an unclosed if', async () => {
    assert.deepEqual(await dots('if true; then\n. "$(dirname "$0")/x.sh"\n'), ['2 script-file x.sh']);
    assert.deepEqual(await dots('if true; then\ncd ..\n. ./y.sh\n'), ['3 computed ./y.sh']);
  });
});

/** Runs the walk with the runtime's visits of a node counted, and gives the visits and the number of commands. */
async function work(code) {
  return withParsedFile(
    'a.sh',
    code,
    (tree) => {
      const proto = TreeSitter.TreeCursor.prototype;
      const original = Object.getOwnPropertyDescriptor(proto, 'currentNode');
      let visits = 0;
      let commands = 0;
      Object.defineProperty(proto, 'currentNode', {
        ...original,
        get() {
          visits++;
          return original.get.call(this);
        },
      });
      try {
        walkShellScript(tree.rootNode, { path: 'a.sh', content: code, language: 'bash' }, () => commands++);
      } finally {
        Object.defineProperty(proto, 'currentNode', original);
      }
      let nodes = 1;
      const cursor = tree.rootNode.walk();
      for (let depth = 0; ; ) {
        if (cursor.gotoFirstChild()) {
          depth++;
          nodes++;
          continue;
        }
        while (depth > 0 && !cursor.gotoNextSibling()) {
          cursor.gotoParent();
          depth--;
        }
        if (depth === 0) break;
        nodes++;
      }
      cursor.delete();
      return { visits, commands, nodes };
    },
    'bash',
  );
}

describe('long and deep inputs, counted in visits of nodes', () => {
  const inputs = [
    ['20 000 lines', Array.from({ length: 5000 }, (_, i) => `D${i}=$(dirname "$0")\ncd "$D${i}"\n. "$D${i}/x.sh"\nfor a in 1; do D${i}=2; done`).join('\n'), 5000],
    ['5000 times a &&', `${'a && '.repeat(5000)}b`, 5001],
    ['5000 times a && D=', `${Array.from({ length: 5000 }, (_, i) => `a${i} && D${i}=1`).join(' && ')}`, 5000],
    ['2000 nested if', `${Array.from({ length: 2000 }, (_, i) => `if a; then D${i}=1; `).join('')}${'fi; '.repeat(2000)}`, 2000],
    ['2000 nested brackets', `${'( cd x; '.repeat(2000)}a${' )'.repeat(2000)}`, 2001],
    ['20 000 nested if of one name, read at the end', `${'if a; then D=1; '.repeat(20000)}${'fi; '.repeat(20000)}. $D/x`, 20000],
    ['2000 nested for', `${'for a in 1; do D=$a; '.repeat(2000)}b; ${'done; '.repeat(2000)}`, 1],
    ['10 000 characters of $(', `a ${'$('.repeat(5000)}b${')'.repeat(5000)}`, 1],
    ['10 000 characters of $( unclosed', `a ${'$('.repeat(5000)}`, 0],
    ['5000 branches in a row', Array.from({ length: 5000 }, (_, i) => `if a; then D=${i}; cd x; else D=b; fi; . "$D/x"`).join('\n'), 25000],
    ['10 000 names', `${Array.from({ length: 10000 }, (_, i) => `V${i}=a`).join('\n')}\n${Array.from({ length: 10000 }, (_, i) => `. "$V${i}/x"`).join('\n')}`, 20000],
    ['5000 functions in a chain', Array.from({ length: 5000 }, (_, i) => `f${i}() { D${i}=a; cd x; f${i + 1}; . $D${i}/x; }`).join('\n'), 20000],
    ['5000 functions that end in the next', `${Array.from({ length: 5000 }, (_, i) => `f${i}() { f${i + 1}; }`).join('\n')}\nf5000() { exit 1; }\ncd a || f0\n. ./x`, 5000],
    ['5000 callers of a function that sets any name', `f() { read "$1"; D=a; cd b; }\n${Array.from({ length: 5000 }, (_, i) => `g${i}() { D=b; f; . $D/x; }\ng${i}`).join('\n')}`, 20000],
  ];
  for (const [name, code, commands] of inputs) {
    it(name, async () => {
      const done = await work(code);
      assert.ok(done.commands >= commands, `${done.commands} commands`);
      assert.ok(done.visits <= 6 * done.nodes + 100, `${done.visits} visits for ${done.nodes} nodes`);
    });
  }
});

it('a word of 1 MB costs no more visits than a short one', async () => {
  const words = [(n) => `. "${'a/'.repeat(n)}"`, (n) => `. ${'a'.repeat(n)}`, (n) => `eval '$${'a'.repeat(n)}'`, (n) => `eval '${' ;$a${a'.repeat(n / 4)}'`, (n) => `let '${'a['.repeat(n)}'`, (n) => `let '${'a'.repeat(n)}'`];
  for (const word of words) assert.equal((await work(word(1 << 19))).visits, (await work(word(4))).visits, word(4));
});

describe('what the reader of the grammar leaves to the walk', () => {
  it('a here-document is expanded with its command, before what follows on the line', async () => {
    assert.deepEqual(await dots('true <<E && cd sub\n$(. ./x.sh)\nE\n. ./y.sh'), ['2 script-process x.sh', '4 script-process sub/y.sh']);
    assert.deepEqual(await dots('cd sub && cat <<E | wc\n$(. ./x.sh)\nE'), ['2 script-process sub/x.sh']);
    assert.deepEqual(await dots('while a; do :; done <<E\n$(. ./x.sh)\nE'), ['2 script-process x.sh']);
  });
  it('a name written with a backslash', async () => {
    assert.deepEqual((await shellCommands('\\cd a\n\\. ./y.sh')).at(-1).paths[0], { specifier: 'a/y.sh', callForm: 'script-process' });
  });
  it('the body of a test on its first line cannot be read, so what follows in it has no known start', async () => {
    assert.deepEqual(await dots('@test "x" { cd ..; . ./y.sh\n. ./z.sh\n}\n. ./w.sh', 'app/a.bats'), ['1 computed ./y.sh', '2 computed ./z.sh', '4 script-process w.sh']);
    assert.deepEqual(await dots('@test "x" { load a }\n. ./w.sh', 'app/a.bats'), ['2 script-process w.sh']);
  });
  it('in an error, what the text seems to give or to move is unknown', async () => {
    assert.deepEqual(await dots('D=lib\ncase x { (x) D=b;; }\n. "$D/s/x"', 'app/a.zsh'), ['3 script-part s/x']);
    assert.deepEqual(await dots('for i in 1 2; { . ./x; cd a }\n. ./y', 'app/a.zsh').then((d) => d[0]), '1 computed ./x');
    assert.deepEqual(await dots('D=lib\ncase x { (x) E=b;; }\ncase x { (x) D=b;; }\n. "$D/s/x"', 'app/a.zsh'), ['4 script-part s/x']);
  });
  it('and then nothing a function sets is known either, nor the folder above a cd', async () => {
    assert.deepEqual(await dots('f() { D=b; . "$D/s/x"; }\nfi', 'app/a.zsh'), ['1 script-part s/x']);
    assert.deepEqual(await dots('f() { cd a; . ./y; }\nfi', 'app/a.zsh'), ['1 computed ./y']);
    assert.deepEqual(await dots('. ./y\nfi\ncd a', 'app/a.zsh'), ['1 computed ./y']);
  });
  it('every keyword that stands as a command says so', async () => {
    for (const word of ['then', 'else', 'elif', 'fi', 'do', 'done', 'esac']) assert.deepEqual(await dots(`cd ..\n${word}\n. ./y.sh`, 'app/a.zsh'), ['3 computed ./y.sh'], word);
  });
  it('a stray keyword says the structure is lost', async () => {
    assert.deepEqual(await dots('D=x\ncd ..\nfi\n. ./y.sh\n. "$(dirname "$0")/z.sh"', 'app/a.zsh'), ['4 computed ./y.sh', '5 script-file z.sh']);
  });
});

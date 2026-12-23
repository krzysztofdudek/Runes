// "Where a path starts" of docs/languages/shell.md: a table of words, each with its start and its path.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dots } from '../../helpers/shell.mjs';

const F = 'script-file';
const R = 'script-root';
const P = 'script-process';
const U = 'script-part';
const C = 'computed';

/** Each row: what stands above (may be empty), the word after `.`, the form and the specifier. A specifier left out is the word as it is written. */
const table = (name, rows, file) =>
  describe(name, () => {
    for (const [above, word, form, specifier = word] of rows) {
      it(`${above} . ${word}`, async () => {
        const lines = above === '' ? [] : above.split('\n');
        const got = await dots([...lines, `. ${word}`].join('\n'), file);
        assert.deepEqual(got.slice(-1), [`${lines.length + 1} ${form} ${specifier}`]);
      });
    }
  });

table('the folder of the script', [
  ['', '"$(dirname "$0")/../lib/x.sh"', F, '../lib/x.sh'],
  ['', '"${0%/*}/lib/x.sh"', F, 'lib/x.sh'],
  ['', '"$(dirname "${BASH_SOURCE[0]}")/x.sh"', F, 'x.sh'],
  ['', '"${BASH_SOURCE[0]%/*}/x.sh"', F, 'x.sh'],
  ['', '"${BASH_SOURCE%/*}/x.sh"', F, 'x.sh'],
  ['', '"$(dirname -- "$BASH_SOURCE")/x.sh"', F, 'x.sh'],
  ['', '"$(dirname "${BASH_SOURCE[0]:-$0}")/x.sh"', F, 'x.sh'],
  ['', '"`dirname $0`/x.sh"', F, 'x.sh'],
  ['', '$(dirname $0)/x.sh', F, 'x.sh'],
  ['', '"$(dirname "$(dirname "$0")")/x.sh"', F, '../x.sh'],
  ['', '"$(dirname "$0")/lib/../x.sh"', F, 'x.sh'],
  ['', '"$(dirname "$(dirname "$0")/a/b")/x.sh"', F, 'a/x.sh'],
  ['', '"$(cd "$(dirname "$0")" && pwd)/x.sh"', F, 'x.sh'],
  ['', '"$(cd -- "$(dirname -- "$0")/.." >/dev/null 2>&1 && pwd -P)/x.sh"', F, '../x.sh'],
  ['', '"$(realpath "$(dirname "$0")/..")/x.sh"', F, '../x.sh'],
  ['', '"$(dirname "$(readlink -f "$0")")/x.sh"', F, 'x.sh'],
  ['', '"$(echo "$(dirname "$0")")/x.sh"', F, 'x.sh'],
  ['', '"$0"', F, 'a.sh'],
  ['D=$(dirname "$0")', '"${D%/}/x.sh"', F, 'x.sh'],
  ['D=$(dirname "$0")', '"${D:?no folder}/x.sh"', F, 'x.sh'],
  ['D="$(cd "$(dirname "$0")" && pwd)"', '"$D/../lib/x.sh"', F, '../lib/x.sh'],
  ['D=$(dirname "$0")\nD=$(cd "$D/.." && pwd)', '"$D/lib/x.sh"', F, '../lib/x.sh'],
  ['export D="${0%/*}"', '$D/x.sh', F, 'x.sh'],
  ['readonly D="${0%/*}"', '$D/x.sh', F, 'x.sh'],
  ['D=$(dirname "$0")', '"$D"/x.sh', F, 'x.sh'],
  ['D=$(dirname "$0")\nE=.sh', '"$D/x$E"', F, 'x.sh'],
  ['', `"$(dirname "$0")"'/li'b/\\x.sh`, F, 'lib/x.sh'],
  ['', '"$(dirname "$0")/~/x.sh"', F, './~/x.sh'],
  ['', `"$(dirname "$0")"/$'x.sh'`, F, 'x.sh'],
  ['D="$(dirname "$0")/"', '"${D%/}/x.sh"', F, 'x.sh'],
  ['D="$(dirname "$0")/a b"', '"$D/x.sh"', F, 'a b/x.sh'],
]);

table('bats knows the folder of the test', [['', '"$BATS_TEST_DIRNAME/../x.sh"', F, '../x.sh']], 'app/a.bats');
// bats runs a preprocessed copy of the test from its own folders, so `$0` and `BASH_SOURCE` name those.
table('in a .bats file $0 and BASH_SOURCE are files of bats', [
  ['', '"$(dirname "$0")/lib/x.sh"', U, 'lib/x.sh'],
  ['', '"${BASH_SOURCE[0]%/*}/x.sh"', C],
], 'app/a.bats');
table('setup_suite.bash knows its folder', [['', '"$BATS_TEST_DIRNAME/x.sh"', F, 'x.sh']], 'app/setup_suite.bash');
table('a helper of bats does not', [['', '"$BATS_TEST_DIRNAME/lib/x.sh"', U, 'lib/x.sh']], 'app/helper.bash');

table('zsh', [
  ['', '"${0:h}/x.zsh"', F, 'x.zsh'],
  ['', '"${0:a:h}/x.zsh"', F, 'x.zsh'],
  ['', '"${0:A:h}/../x.zsh"', F, '../x.zsh'],
  ['', '"$(dirname "$0")/x.zsh"', F, 'x.zsh'],
  ['D=$(dirname "$0")', '$D/x.zsh', F, 'x.zsh'],
  ['D=a/b', '"$D:h/x.zsh"', C],
  ['D=a/b', '$D:h/x.zsh', C],
  ['D=ab', '"$D[1]/x.zsh"', C],
  ['D=a', '"$=D/x.zsh"', C],
  ['D=a', '"$~D/x.zsh"', C],
  ['D=a', '"$^D/x.zsh"', C],
  ['D=a', '"$+D/x.zsh"', C],
  ['D=a\nE=b', '"$D:$E/x.zsh"', P, 'a:b/x.zsh'],
  ['D=a', '"$D/s/x.zsh"', P, 'a/s/x.zsh'],
  ['D=a\n: ${D::=b}', '"$D/s/x.zsh"', U, 's/x.zsh'],
], 'app/a.zsh');
table('in bash the same marks are text', [
  ['D=a', '"$D:h/x.sh"', P, 'a:h/x.sh'],
  ['D=a', '"$D[1]/x.sh"', P, 'a[1]/x.sh'],
]);

table('the root of the repository', [
  ['', '"$(git rev-parse --show-toplevel)/lib/x.sh"', R, 'lib/x.sh'],
  ['R=$(git rev-parse --show-toplevel)', '$R/x.sh', R, 'x.sh'],
  ['cd "$(git rev-parse --show-toplevel)"', './lib/x.sh', R, 'lib/x.sh'],
  ['cd a', '"$(git rev-parse --show-toplevel)/x.sh"', R, 'x.sh'],
  ['cd "$(dirname "$0")/.."', '"$(git rev-parse --show-toplevel)/x.sh"', R, 'x.sh'],
  ['cd "$(git rev-parse --show-toplevel)/a"', '"$(git rev-parse --show-toplevel)/x.sh"', R, 'x.sh'],
  ['cd "$(dirname "$0")/../.."', '"$(git rev-parse --show-toplevel)/x.sh"', C],
  ['cd "$(git rev-parse --show-toplevel)/.."', '"$(git rev-parse --show-toplevel)/x.sh"', C],
  ['cd ..', '"$(git rev-parse --show-toplevel)/x.sh"', C],
]);

table('the folder the shell stands in', [
  ['', './x.sh', P, 'x.sh'],
  ['', '../x.sh', P, '../x.sh'],
  ['', 'a/x.sh', P, 'a/x.sh'],
  ['', 'x.sh', P, 'x.sh'],
  ['', '"$PWD/x.sh"', P, 'x.sh'],
  ['', '"$(pwd)/a/x.sh"', P, 'a/x.sh'],
  ['', '"./a b/x.sh"', P, 'a b/x.sh'],
  ['', '/etc/x.sh', P, '/etc/x.sh'],
  ['', '~/x.sh', P, '~/x.sh'],
  ['', '"$HOME/x.sh"', P, '~/x.sh'],
  ['', '${HOME}/x.sh', P, '~/x.sh'],
  ['', "'~/x.sh'", P, './~/x.sh'],
  ['', '"~/x.sh"', P, './~/x.sh'],
  ['', '\\~/x.sh', P, './~/x.sh'],
  ['', '~bob/x.sh', P, '~bob/x.sh'],
  ['D="~"', '"$D/x.sh"', P, './~/x.sh'],
  ['cd "~"', './x.sh', P, './~/x.sh'],
  ['cd lib', 'x.sh', P, 'lib/x.sh'],
  ['D=lib', '$D/x.sh', P, 'lib/x.sh'],
  ['D=$(pwd)\ncd sub', '"$D/x.sh"', P, 'x.sh'],
  ['D=lib\ncd sub', '"$D/x.sh"', P, 'sub/lib/x.sh'],
  ['D=/', '"${D%/}x.sh"', P, 'x.sh'],
  ['HOME=/w', '~/x.sh', P, '/w/x.sh'],
  ['HOME=/w', '~bob/x.sh', P, '~bob/x.sh'],
  ['D=lib\nexport D=a E=$D/b', '"$E/x.sh"', P, 'lib/b/x.sh'],
]);
table('ksh gives the names of one line their values one by one', [['D=lib\nexport D=a E=$D/b', '"$E/x.sh"', P, 'a/b/x.sh']], 'app/a.ksh');

table('a variable with an unknown value', [
  ['', '"$ROOT/lib/x.sh"', U, 'lib/x.sh'],
  ['', '${ROOT}/lib/x.sh', U, 'lib/x.sh'],
  ['', '"${D:-/opt}/lib/x.sh"', U, 'lib/x.sh'],
  ['', '"${D:-$(dirname "$0")}/lib/x.sh"', U, 'lib/x.sh'],
  ['', '"$ROOT/../lib/x.sh"', U, 'lib/x.sh'],
  ['', '"$1/lib/x.sh"', U, 'lib/x.sh'],
  ['', '"$ROOT-tools/lib/x.sh"', U, 'lib/x.sh'],
  ['D=$(dirname "$0")', '"${D%/*}/lib/x.sh"', U, 'lib/x.sh'],
  ['D=$ROOT/lib', '"$D/x.sh"', U, 'lib/x.sh'],
  ['cd "$X/t"', './a.sh', U, 't/a.sh'],
]);

table('nothing to go by', [
  ['', '"$f"', C],
  ['', '"$D/x.sh"', C],
  ['', '"${ROOT}lib/x.sh"', C],
  ['', '"$(brew --prefix)/lib/x.sh"', C],
  ['', 'lib/*.sh', C],
  ['', 'lib/{a,b}.sh', C],
  ['', 'lib/?.sh', C],
  ['', '"lib/$name.sh"', C],
  ['', '"$A/$B/lib/x.sh"', C],
  ['', '"$A$B/lib/x.sh"', C],
  ['', '"$ROOT/$name/x.sh"', C],
  ['', 'x/$(date).sh', C],
  ['', "$'a\\tb/x.sh'", C],
  ['', '$"a/x.sh"', C],
  ['', '<(echo x)', C],
  ['', '"$(dirname "$0")"x.sh', C],
  ['', '"x$(dirname "$0")/y.sh"', C],
  ['', '"$(pwd)/$(dirname "$0")/y.sh"', C],
  ['', '"$(dirname -z "$0")/y.sh"', C],
  ['', '"$(readlink "$0")/y.sh"', C],
  ['', '"$(dirname "$0" | head -1)/y.sh"', C],
  ['', '"$(dirname "$0" >/dev/null)/y.sh"', C],
  ['', '~+/x.sh', C],
  ['P=$(brew --prefix)', '"$P/lib/x.sh"', C],
  ['P=$(brew --prefix)\nQ=$P/opt', '"$Q/lib/x.sh"', C],
  ['P=$(brew --prefix)\n[ -n "$X" ] && P=/opt', '"$P/lib/x.sh"', C],
  ['D="a b"', '$D/x.sh', C],
  ['D="*"', 'lib/$D', C],
  ['dirname() { echo /; }', '"$(dirname "$0")/y.sh"', C],
  ['cd "$X"\nR=$(git rev-parse --show-toplevel)', '"$R/lib/x.sh"', C],
  ['', 'lib/@(a|b).sh', C],
  ['D="$(dirname "$0")/a b"', '$D/x.sh', C],
  ['D="$X/*"', '$D/s/x.sh', C],
  ['D="$(dirname "$0")/"', '"${D%/}x.sh"', C],
  ['read -r HOME', '~/lib/x.sh', C],
]);

table('each way a variable becomes unknown', [
  ['D=lib\nif true; then D=b; fi', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nfor i in 1; do D=b; done', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nwhile x; do D=b; done', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\ncase $x in y) D=b;; esac', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\ntrue || D=b', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\n[ -n "$X" ] && D=b', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nread -r D', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nfor D in a b; do :; done', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\ngetopts ab D', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nprintf -v D x', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nmapfile -t D <f', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nunset D', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nD+=b', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=(lib b)', '"$D/s/x.sh"', U, 's/x.sh'],
  ['declare -a D', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nD[1]=b', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\n(( D = 1 ))', '"$D/s/x.sh"', U, 's/x.sh'],
  [': "${D:=lib}"', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\neval "D=b"', '"$D/s/x.sh"', U, 's/x.sh'],
  ["D=lib\nc='D=b'\neval \"$c\"", '"$D/s/x.sh"', U, 's/x.sh'],
  ['f() { D=b; }\nD=lib', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nlocal D', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nif x; then D=b\nfi', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nprintf -vD x', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nlet D=2', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nlet "D += 2"', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\ndeclare "D=b"', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nexport "D=b"', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nD=b :', '"$D/s/x.sh"', U, 's/x.sh'],
  ['D=lib\nx=${ D=b; }', '"$D/s/x.sh"', P, 'b/s/x.sh'],
  ['D=lib\nshopt -s lastpipe\necho | { D=b; }', '"$D/s/x.sh"', U, 's/x.sh'],
]);

/** Each row: what stands above `. "$D/s/x.sh"`, where `D` was `lib` before. */
const KNOWN = [P, 'lib/s/x.sh'];
const LOST = [U, 's/x.sh'];
table('a name that is computed may be any name', [
  ['read "$v"', LOST],
  ['read -rp "name: " "$v"', LOST],
  ['read "${p}_x" y', LOST],
  ['printf -v "$v" x', LOST],
  ['printf -v"$v" x', LOST],
  ['mapfile -t "$v" <f', LOST],
  ['getopts ab "$v"', LOST],
  ['unset "$v"', LOST],
  ['unset -v "$v"', LOST],
  ['declare "$v=b"', LOST],
  ['declare -g "$v"=b', LOST],
  ['readonly "$v=b"', LOST],
  ['export $(cat .env)', LOST],
  ['eval "$v=b"', LOST],
  ['eval "${v}_x=\\"b\\""', LOST],
  ['declare -n r=D\nr=b', LOST],
  ['nameref r=D\nr=b', LOST],
  ['declare -n r=D\nread r', LOST],
  ['if x; then read "$v"; fi', LOST],
  ['for i in 1 2; do read "$v"; done', LOST],
  ['set_it() { read "$1"; }\nset_it D', LOST],
  ['set_it() { read "$1"; }\nby() { set_it "$1"; }\nby D', LOST],
  ['(read "$v")', KNOWN],
  ['x=$(read "$v")', KNOWN],
  ['read "$v" | cat', KNOWN],
  ['set_it() { read "$1"; }', KNOWN],
  ['set_it() { local "$1=b"; }\nset_it D', KNOWN],
  ['read "a[$i]"', KNOWN],
  ['read -p "$v" y', KNOWN],
  ['read -rp"$v" y', KNOWN],
  ['unset -f "$v"', KNOWN],
  ['export -f "$v"', KNOWN],
  ['declare -p "$v"', KNOWN],
  ['eval "$v --a=b"', KNOWN],
  ['eval "x=$v"', KNOWN],
  ['local E="$v"', KNOWN],
  ['read "$v"\nD=lib', KNOWN],
].map(([above, [form, path]]) => [`D=lib\n${above}`, '"$D/s/x.sh"', form, path]));
table('and in a loop it reaches the lines above it', [['D=lib\nfor i in 1 2; do', '"$D/s/x.sh"; read "$v"; done', U, 's/x.sh']]);

table('what a branch holds inside, and what brackets take away', [
  ['if x; then\nD=$(dirname "$0")', '"$D/x.sh"\nfi', F, 'x.sh'],
  ['D=$(dirname "$0")\n(D=b)', '"$D/x.sh"', F, 'x.sh'],
  ['D=$(dirname "$0")\nx=$(D=b)', '"$D/x.sh"', F, 'x.sh'],
  ['D=$(dirname "$0")\nD=b | cat', '"$D/x.sh"', F, 'x.sh'],
  ['D=$(dirname "$0")\nD=b &', '"$D/x.sh"', F, 'x.sh'],
  ['D=$(dirname "$0")\nD=b cmd', '"$D/x.sh"', F, 'x.sh'],
  ['mkdir -p d && D=$(dirname "$0")', '"$D/x.sh"', F, 'x.sh'],
  ['D=$(dirname "$0") || exit 1', '"$D/x.sh"', F, 'x.sh'],
]);

// One row for each condition a change could take out without the tables above noticing.
table('commands that print a path, and what sends it away', [
  ['D=~/a', '"$(dirname "$D")/x.sh"', P, '~/x.sh'],
  ['', '"$(dirname lib)/x.sh"', P, 'x.sh'],
  ['', '"$(dirname lib/a)/x.sh"', P, 'lib/x.sh'],
  ['', '"$(dirname "$X")/lib/x.sh"', U, 'lib/x.sh'],
  ['', '"$(dirname "$(brew --prefix)")/lib/x.sh"', C],
  ['', '"$(dirname a b)/lib/x.sh"', C],
  ['', '"$(dirname)/lib/x.sh"', C],
  ['', '"$(realpath "")/x.sh"', C],
  ['', '"$(realpath a b)/x.sh"', C],
  ['', '"$(readlink -m a)/x.sh"', C],
  ['', '"$(tool -f a)/x.sh"', C],
  ['', '"$(echo -- a)/x.sh"', C],
  ['', '"$(pwd -L)/x.sh"', P, 'x.sh'],
  ['', '"$(pwd -W)/x.sh"', C],
  ['', '"$(tool -P)/x.sh"', C],
  ['', '"$(git rev-parse --git-dir)/x.sh"', C],
  ['', '"$(hg rev-parse --show-toplevel)/x.sh"', C],
  ['', '"$(dirname "$0" 2>/dev/null)/x.sh"', F, 'x.sh'],
  ['', '"$(dirname "$0" 2>&1)/x.sh"', F, 'x.sh'],
  ['', '"$(dirname "$0" </dev/null)/x.sh"', F, 'x.sh'],
  ['', '"$(dirname "$0" >&2)/x.sh"', C],
  ['', '"$(dirname "$0" >&1)/x.sh"', F, 'x.sh'],
  ['', '"$(dirname "$0" 1>&1)/x.sh"', F, 'x.sh'],
  ['', '"$(dirname "$0" 1>f)/x.sh"', C],
  ['', '"$(dirname "$0" &>/dev/null)/x.sh"', C],
  ['', '"$(cd a && cd b && pwd)/x.sh"', P, 'a/b/x.sh'],
  ['', '"$(cd a; pwd)/x.sh"', C],
  ['', '"$(x && pwd)/a/x.sh"', C],
  ['', '"$(x && cd a && pwd)/x.sh"', C],
  ['', '"$(cd a && x && pwd)/x.sh"', C],
  ['', '"$(x || pwd)/a/x.sh"', C],
  ['', '"$(cd a || cd b && pwd)/x.sh"', C],
  ['', '"$(cd a && cd b || cd c && pwd)/x.sh"', C],
]);
table('expansions and quotes', [
  ['cd "$0"', './x.sh', C],
  ['', '"$0.d/x.sh"', C],
  ['', '"${0:h}/lib/x.sh"', U, 'lib/x.sh'],
  ['', '"${BASH_SOURCE[1]%/*}/lib/x.sh"', U, 'lib/x.sh'],
  ['', '"$(dirname "${BASH_SOURCE[0]:-$1}")/lib/x.sh"', U, 'lib/x.sh'],
  ['D=lib', '"${D[0]}/s/x.sh"', U, 's/x.sh'],
  ['D=lib', '"${D:-$0}/s/x.sh"', U, 's/x.sh'],
  ['P=$(brew --prefix)', '"${P%/*}/lib/x.sh"', C],
  ['P=$(brew --prefix)\nfor i in 1 2; do', '"$P/lib/x.sh"; P=a; done', C, '"$P/lib/x.sh"'],
  ['', "${D:-'}'}/lib/x.sh", U, 'lib/x.sh'],
  ['', '${D:-\\}}/lib/x.sh', U, 'lib/x.sh'],
  ['', '"$((a + 1))/lib/x.sh"', U, 'lib/x.sh'],
  ['', '"$((a[(1)] + 1))/lib/x.sh"', U, 'lib/x.sh'],
  ['', '"$[a + 1]/lib/x.sh"', U, 'lib/x.sh'],
  ['', '"a$/x.sh"', P, 'a$/x.sh'],
  ['', `"a$'b'/x.sh"`, P, `a$'b'/x.sh`],
  ['', `"a$"/x.sh`, P, 'a$/x.sh'],
  ['', '"a\\b/x.sh"', P, 'a\\b/x.sh'],
  ['', '"a\\"b/x.sh"', P, 'a"b/x.sh'],
  ['', '~-/x.sh', C],
  ['', '~/a/../x.sh', P, '~/x.sh'],
  ['', '""', C],
  ['', 'a/', P, 'a/'],
  ['', '"$(dirname "$0")/a/."', F, 'a/'],
  ['', 'a{b}/x.sh', P, 'a{b}/x.sh'],
  ['', '>(cat)', C],
  ['D=a*', '"$D/x.sh"', P, 'a*/x.sh'],
  ['E="a b"\nD=$E', '"$D/x.sh"', P, 'a b/x.sh'],
]);
table('only $0 has a folder in zsh', [
  ['', '"${0:t}/lib/x.zsh"', U, 'lib/x.zsh'],
  ['D=a/b', '"${D:h}/lib/x.zsh"', U, 'lib/x.zsh'],
  ['', '"${BASH_SOURCE[0]%/*}/lib/x.zsh"', U, 'lib/x.zsh'],
], 'app/a.zsh');
table('what the shell does to a name', [
  ['read -ra D <<<x', LOST],
  ['for ((D=0; D<1; D++)); do :; done', LOST],
  [': $((D=1))', LOST],
  ['declare -g D', LOST],
  ['declare -i D=2', LOST],
  ['f() { declare -g D=b; }', LOST],
  ['f() { declare -g "D=b"; }', LOST],
  ['f() { export "D=b"; }', LOST],
  ['f() { declare -a D; }', LOST],
  ['into() { read "$1"; }\na() { into x; }\nb() { into x; }\na', LOST],
  ['into() { read "$1"; }\na() { into x; }\nb() { into x; }\nb', LOST],
  ['x && D=b || y', LOST],
  ['x && D=b || y || z', LOST],
  ['for i in 1 2; do eval "D=b"; done', LOST],
  ['if x; then (E=c; D=b); fi; if x; then D=c; fi', LOST],
  ['if x; then if y; then D=b; fi; fi', LOST],
  ...[': x', '. ./z', 'eval x', 'exec 3>f', 'export E=1', 'readonly E=1', 'set x', 'shift', 'times', 'trap x', 'unset x'].map((c) => [`D=b ${c}`, LOST]),
  ['D=b command x', KNOWN],
  ['printf %s D', KNOWN],
  ['export D', KNOWN],
  ['readonly D', KNOWN],
  ['declare "x=$v"', KNOWN],
  ['f() { typeset D=b; }', KNOWN],
  ['f() { declare D=b; }', KNOWN],
  ['f() { local "D=b"; }', KNOWN],
  ['f() { local D; D=b; }', KNOWN],
  ['(if x; then D=b; fi)', KNOWN],
  ['if x; then (D=b); fi', KNOWN],
  ['for i in 1 2; do (D=b); done', KNOWN],
].map(([above, [form, path]]) => [`D=lib\n${above}`, '"$D/s/x.sh"', form, path]));
table('names the shell itself fills', [
  ['REPLY=lib\nread', '"$REPLY/s/x.sh"', U, 's/x.sh'],
  ['MAPFILE=lib\nmapfile <f', '"$MAPFILE/s/x.sh"', U, 's/x.sh'],
  ['OPTARG=lib\ngetopts ab o', '"$OPTARG/s/x.sh"', U, 's/x.sh'],
]);

// What a command of a script uses: `source`, a script or a program it runs, the words that run another command, shells and interpreters, and everything that only looks like a use.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { shellUses } from '../../helpers/shell-uses.mjs';

/** Each row: a script of `app/a.sh` and its uses. */
const table = (rows, file) => {
  for (const [code, want] of rows) it(JSON.stringify(code), async () => assert.deepEqual(await shellUses(code, file), want));
};

describe('source and .', () => {
  table([
    ['source lib/x.sh', ['1 script-process lib/x.sh']],
    ['. ./x.sh a b', ['1 script-process x.sh']],
    ['source x.sh', ['1 script-process x.sh']],
    ['source -- x.sh', ['1 script-process x.sh']],
    ['\\source x.sh\n\\. y.sh', ['1 script-process x.sh', '2 script-process y.sh']],
    ['"source" x.sh', ['1 script-process x.sh']],
    ['builtin source x.sh\ncommand . y.sh', ['1 script-process x.sh', '2 script-process y.sh']],
    ['time source x.sh', ['1 script-process x.sh']],
    ['. "$(dirname "$0")/x.sh"', ['1 script-file x.sh']],
    ['. "$ROOT/lib/x.sh"', ['1 script-part lib/x.sh']],
    ['. "$f"', ['1 computed "$f"']],
    ['source -p lib x.sh', ['1 computed x.sh']],
    ['source', []],
    ['source <(cat x.sh)', []],
    ['source -x y.sh', []],
    ['source /etc/x.sh', ['1 script-process /etc/x.sh']],
  ]);
});

describe('a script or a program as a command', () => {
  table([
    ['./x.sh -v', ['1 script-process x.sh']],
    ['a/x', ['1 script-process a/x']],
    ['"$(dirname "$0")/x.sh"', ['1 script-file x.sh']],
    ['"$ROOT/bin/x"', ['1 script-part bin/x']],
    ['"$ROOT/x"', ['1 computed "$ROOT/x"']],
    ['"$(brew --prefix)/bin/x"', ['1 computed "$(brew --prefix)/bin/x"']],
    ['D=$(dirname "$0")\nt="$D/x.sh"\n"$t" a', ['3 script-file x.sh']],
    ['cd sub\n./x.sh', ['2 script-process sub/x.sh']],
    ['if ./x.sh; then echo $(./y.sh); fi', ['1 script-process x.sh', '1 script-process y.sh']],
    ['cat <<E\n$(./x.sh)\nE', ['2 script-process x.sh']],
    ['f() { ./x.sh; }\n./y.sh', ['1 script-process x.sh', '2 script-process y.sh']],
  ]);
});

describe('words that run another command', () => {
  table([
    ['sudo ./x.sh', ['1 script-process x.sh']],
    ['sudo -u root ./x.sh', ['1 script-process x.sh']],
    ['sudo -uroot -E -g wheel -- ./x.sh', ['1 script-process x.sh']],
    ['sudo -nu root A=1 ./x.sh', ['1 script-process x.sh']],
    ['sudo --user root --preserve-env=HOME ./x.sh', ['1 script-process x.sh']],
    ['sudo --user=root -C 3 -p "pw: " -r role -t type -T 5 ./x.sh', ['1 script-process x.sh']],
    ['sudo -s ./x.sh', ['1 script-process x.sh']],
    ['sudo -l ./x.sh\nsudo -e ./x.sh\nsudo -v\nsudo -h host ./x.sh\nsudo -i ./x.sh\nsudo -D /d ./x.sh\nsudo -R /d ./x.sh\nsudo --nonsense ./x.sh\nsudo -U u ./x.sh\nsudo --other-user=u ./x.sh', []],
    ['env A=1 "B=$C" ./x.sh', ['1 script-process x.sh']],
    ['env -i -u X -a name --unset=Y - A=1 ./x.sh', ['1 script-process x.sh']],
    ['env -C dir ./x.sh\nenv -S "./x.sh -v"\nenv --chdir=dir ./x.sh\nenv', []],
    ['timeout 5 ./x.sh', ['1 script-process x.sh']],
    ['timeout -k 5 -s KILL --foreground -v 10 ./x.sh', ['1 script-process x.sh']],
    ['timeout --kill-after=5 --signal KILL -- 10 ./x.sh', ['1 script-process x.sh']],
    ['nice ./x.sh\nnice -n 5 ./y.sh\nnice -10 ./z.sh\nnice --adjustment=5 ./w.sh', ['1 script-process x.sh', '2 script-process y.sh', '3 script-process z.sh', '4 script-process w.sh']],
    ['nohup ./x.sh &', ['1 script-process x.sh']],
    ['exec ./x.sh\nexec -c -l -a name ./y.sh\nexec 3>&1', ['1 script-process x.sh', '2 script-process y.sh']],
    ['command -p ./x.sh\ncommand -v ./x.sh\ncommand -V ./x.sh', ['1 script-process x.sh']],
    ['time ./x.sh\ntime -p ./y.sh\ncommand time -o out -f %e ./z.sh', ['1 script-process x.sh', '2 script-process y.sh', '3 script-process z.sh']],
    ['ls | xargs ./x.sh', ['1 script-process x.sh']],
    ['xargs -0 -n 1 -P 4 -L1 -s 100 -a f -d , -E end ./x.sh', ['1 script-process x.sh']],
    ['xargs -I {} -r -t -x bash x.sh {}', ['1 script-process x.sh']],
    ['xargs -I % bash lib/%\nxargs -i sh {}', ['1 computed lib/%', '2 computed {}']],
    ['xargs --max-args 1 --replace={} --no-run-if-empty ./x.sh', ['1 script-process x.sh']],
    ['sudo env A=1 nice -n 5 timeout 5 ./x.sh', ['1 script-process x.sh']],
    ['/usr/bin/env bash x.sh\n/usr/bin/sudo ./y.sh', ['1 script-process x.sh', '2 script-process y.sh']],
    ['sudo source x.sh\nenv . x.sh\nxargs source x.sh\nnohup . x.sh\nexec source x.sh', []],
    ['run ./x.sh', []],
  ]);
  describe('in bats', () => {
    table([
      ['@test "t" {\n  run ./x.sh -v\n}', ['2 script-process x.sh']],
      ['@test "t" {\n  run -127 ./x.sh\n  run ! ./y.sh\n  run --separate-stderr --keep-empty-lines -- ./z.sh\n  run -1 bash w.sh\n  run =1 ./v.sh\n}', ['2 script-process x.sh', '3 script-process y.sh', '4 script-process z.sh', '5 script-process w.sh']],
      ['@test "t" { ./x.sh; }', []],
    ], 'app/a.bats');
  });
});

describe('shells and interpreters', () => {
  table([
    ['bash x.sh', ['1 script-process x.sh']],
    ['sh -e x.sh\ndash x\nash x\nksh x\nmksh x\nzsh x', ['1 script-process x.sh', '2 script-process x', '3 script-process x', '4 script-process x', '5 script-process x', '6 script-process x']],
    ['bash -eo pipefail x.sh\nbash +o posix -O extglob y.sh\nbash --rcfile rc --norc -- z.sh\nbash - w.sh', ['1 script-process x.sh', '2 script-process y.sh', '3 script-process z.sh', '4 script-process w.sh']],
    ['bash -c ./x.sh\nbash -ec "./x.sh"\nbash -s ./x.sh\nbash --version\nbash\nsh < x.sh\nbash <(curl x/y.sh)', []],
    ['bash "$0"\nbash "$1"', ['1 script-file a.sh', '2 computed "$1"']],
    ['python x.py -a\npython3 -u -W ignore -X dev y.py\nnode z.mjs\nnode -r ./s.js --max-old-space-size=1 w.cjs', ['1 script-process x.py', '2 script-process y.py', '3 script-process z.mjs', '4 script-process w.cjs']],
    ['python -m a.b x.py\npython -c "p" x.py\nnode -e "p" x.js\nnode -p 1 x.js\npython configure\npython "$f"\nruby x.rb\nperl x.pl\nphp x.php\nawk -f x.awk\nmake -C x\ndocker build -f a/Dockerfile .', []],
    ['python "$(brew --prefix)/x.py"', ['1 computed "$(brew --prefix)/x.py"']],
  ]);
});

describe('what is no use', () => {
  table([
    ['grep x.sh\nx.sh', []],
    ['/usr/bin/x.sh a\n~/bin/x.sh b\n"$HOME/bin/x.sh"\n/bin/bash', []],
    ['$CC a.c\n"$1" b\n"${CMD[@]}"\n$(which x)\n$X.sh\n$(cat d/f)\n"$0" again\nB=/bin/bash\n$B x.sh\n$SUDO ./x.sh ', []],
    ['S=sudo\n$S ./x.sh', []],
    // zsh sets `$1` so, and the grammar reads a command: the `/` stands inside `$( )`.
    ['1="$(echo "$1" | sed -E \'s/([&|()<>^])/^\\1/g\')"', []],
    ['eval "./x.sh"\ntrap "./x.sh" EXIT\nssh h ./x.sh\nssh h "./x.sh"\ndocker run --rm i ./x.sh\nfind . -exec ./x.sh {} +\nsu -c ./x.sh', []],
    ['echo source x.sh\ntype source\nalias s="source x.sh"\nalias source=x', []],
    ["# source x.sh\necho '. ./x.sh'\ncat <<'E'\n. ./x.sh\n./x.sh\nE\necho \"source x.sh\"", []],
    ['cat ./x.sh\ncp a/x.sh b\n[ -f ./x.sh ]\n[[ -x ./x.sh ]]\ntest -f ./x.sh\nchmod +x ./x.sh', []],
    ['source() { :; }\nsource ./x.sh\n. ./y.sh', ['3 script-process y.sh']],
    ['.() { :; }\n. ./x.sh', []],
    ['a/b() { :; }\na/b c', []],
    ['load x', []],
    ['install=x.install', []],
    ['autoload -Uz x\nbats_load_library x', []],
  ]);
});

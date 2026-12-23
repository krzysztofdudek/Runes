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
    ['source -p lib x.sh\nsource -p', ['1 computed x.sh']],
    ['source -- -x.sh\nsource -- -p lib x.sh', ['1 script-process -x.sh', '2 script-process -p']],
    ['source', []],
    ['source <(cat x.sh)', []],
    ['source -x y.sh', []],
    ['source /etc/x.sh', ['1 script-process /etc/x.sh']],
  ]);
});

describe('a script or a program as a command', () => {
  table([
    ['SUDO=\n$SUDO ./x.sh', ['2 script-process x.sh']],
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
    // The option waits for its value, as in a file somebody is typing.
    ['sudo -u\n./x.sh', ['2 script-process x.sh']],
    ['sudo --user\n./x.sh', ['2 script-process x.sh']],
    ['ls | xargs -n\n./x.sh', ['2 script-process x.sh']],
    // Behind `--` sudo looks for a program named `A=1`.
    ['sudo -- A=1 ./x.sh', []],
    ['sudo -l ./x.sh\nsudo -e ./x.sh\nsudo -v\nsudo -h host ./x.sh\nsudo -i ./x.sh\nsudo -D /d ./x.sh\nsudo -R /d ./x.sh\nsudo --nonsense ./x.sh\nsudo -U u ./x.sh\nsudo --other-user=u ./x.sh', []],
    ['env A=1 "B=$C" ./x.sh', ['1 script-process x.sh']],
    ['env -i -u X -a name --unset=Y - A=1 ./x.sh', ['1 script-process x.sh']],
    ['env -C dir ./x.sh\nenv -S "./x.sh -v"\nenv --chdir=dir ./x.sh\nenv\nenv -0 ./x.sh\nenv --null ./x.sh', []],
    ['env -- A=1 ./x.sh', ['1 script-process x.sh']],
    ['timeout 5 ./x.sh', ['1 script-process x.sh']],
    ['timeout -k 5 -s KILL --foreground -v 10 ./x.sh', ['1 script-process x.sh']],
    ['timeout --kill-after=5 --signal KILL -- 10 ./x.sh', ['1 script-process x.sh']],
    ['nice - ./x.sh', []],
    ['sudo --stdin=a ./x.sh', []],
    ['sudo "${X:=a}" ./x.sh\nenv $(z a=b) ./x.sh\nenv `z a=b` ./x.sh', []],
    ['env -i bash {}/x.sh', ['1 script-process {}/x.sh']],
    ['toString -x ./x.sh', []],
    ['\\time source x.sh', []],
    ['nice ./x.sh\nnice -n 5 ./y.sh\nnice -10 ./z.sh\nnice --adjustment=5 ./w.sh', ['1 script-process x.sh', '2 script-process y.sh', '3 script-process z.sh', '4 script-process w.sh']],
    ['nohup ./x.sh &', ['1 script-process x.sh']],
    ['exec ./x.sh\nexec -c -l -a name ./y.sh\nexec 3>&1', ['1 script-process x.sh', '2 script-process y.sh']],
    ['command -p ./x.sh\ncommand -v ./x.sh\ncommand -V ./x.sh', ['1 script-process x.sh']],
    ['time ./x.sh\ntime -p ./y.sh\ncommand time -o out -f %e ./z.sh', ['1 script-process x.sh', '2 script-process y.sh', '3 script-process z.sh']],
    ['ls | xargs ./x.sh', ['1 script-process x.sh']],
    ['xargs -0 -n 1 -P 4 -L1 -s 100 -a f -d , -E end ./x.sh', ['1 script-process x.sh']],
    ['xargs -I {} -r -t -x bash x.sh {}', ['1 script-process x.sh']],
    ['xargs -I % bash lib/%\nxargs -i sh {}', ['1 computed lib/%', '2 computed {}']],
    ['xargs -0I % bash lib/%\nxargs -rI% bash lib/%\nxargs -0i sh {}\nxargs -tix sh a/x.sh\nxargs --replace sh {}\nxargs --replace=x sh a/x.sh', ['1 computed lib/%', '2 computed lib/%', '3 computed {}', '4 computed a/x.sh', '5 computed {}', '6 computed a/x.sh']],
    ['xargs --null -I % bash lib/%\nxargs --replace= sh {}\nxargs -I', ['1 computed lib/%', '2 computed {}']],
    ['xargs --max-args 1 --replace={} --no-run-if-empty ./x.sh', ['1 script-process x.sh']],
    ['sudo env A=1 nice -n 5 timeout 5 ./x.sh', ['1 script-process x.sh']],
    ['/usr/bin/env bash x.sh\n/usr/bin/sudo ./y.sh', ['1 script-process x.sh', '2 script-process y.sh']],
    ['~/bin/bash x.sh\n/opt/$V/bin/bash x.sh\ntools/bash x.sh', ['1 script-process x.sh', '2 script-process x.sh', '3 script-process tools/bash']],
    ['sudo source x.sh\nenv . x.sh\nxargs source x.sh\nnohup . x.sh\nexec source x.sh', []],
    ['run ./x.sh', []],
  ]);
  describe('in bats', () => {
    table([
      ['@test "t" {\n  run ./x.sh -v\n}', ['2 script-process x.sh']],
      ['@test "t" {\n  run -127 ./x.sh\n  run ! ./y.sh\n  run --separate-stderr --keep-empty-lines -- ./z.sh\n  run -1 bash w.sh\n  run =1 ./v.sh\n}', ['2 script-process x.sh', '3 script-process y.sh', '4 script-process z.sh', '5 script-process w.sh']],
      ['@test "t" { ./x.sh; }', ['1 script-process x.sh']],
      ['@test "t" { bash x.sh -v; run ./y.sh\n  ./z.sh\n}', ['1 script-process x.sh', '1 script-process y.sh', '2 script-process z.sh']],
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
    ['node a.ts\nnode b.mts\nnode --no-warnings c.cts\nnode d.tsx', ['1 script-process a.ts', '2 script-process b.mts', '3 script-process c.cts']],
    ['python -m a.b x.py\npython -c "p" x.py\nnode -e "p" x.js\nnode -p 1 x.js\npython configure\npython "$f"\nruby x.rb\nperl x.pl\nphp x.php\nawk -f x.awk\nmake -C x\ndocker build -f a/Dockerfile .', []],
    ['python "$(brew --prefix)/x.py"', ['1 computed "$(brew --prefix)/x.py"']],
    ['python -V x.py\npython -uh x.py\npython "-?" x.py\npython --version x.py\npython --help x.py\nnode -v x.js\nnode -h x.js\nnode --version x.js\nnode --help x.js', []],
    ['node --env-file-if-exists ./s.js --unhandled-rejections=warn x.js', ['1 script-process x.js']],
  ]);
});

describe('what is no use', () => {
  table([
    ['grep x.sh\nx.sh', []],
    ['/usr/bin/x.sh a\n~/bin/x.sh b\n"$HOME/bin/x.sh"\n/bin/bash', []],
    ['a/ b\n../.. c\n"$X/lib/.." d\n"$X/./" e', []],
    // A quote nobody closed puts lines into one word.
    ["a/b'\nc\n' d\n$(x)/b'\nc\n' d", []],
    ['$(x)/b\\\nc d\n"$(\nx)/b" d', ['1 computed $(x)/b\\\nc', '3 computed "$(\nx)/b"']],
    ['python - x.py\nnode - x.js', []],
    ['f=a/x.py\npython "$f"\ng=a/x\npython "$g" y.py', ['2 script-process a/x.py']],
    ['deno x.js\ncat x.js', []],
    // The `/` stands inside an expansion.
    ['${X:-a/b}$(y)\n$((4/2))$(y)', []],
    ['$(x)/y\n"$(x)/y"\n$(x)"a/y"', ['1 computed $(x)/y', '2 computed "$(x)/y"', '3 computed $(x)"a/y"']],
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

describe('a function of the file named like a word Runes knows', () => {
  table([
    ['sudo() { :; }\nsudo ./x.sh', []],
    ['function env { :; }\nenv A=1 ./x.sh', []],
    ['run() { :; }\nrun ./x.sh', []],
    ['bash() { :; }\nbash x.sh\n"bash" x.sh\ntime bash x.sh\nsh y.sh', ['5 script-process y.sh']],
    ['python() { :; }\npython x.py\npython3 y.py', ['3 script-process y.py']],
    ['node() { :; }\nnode x.js', []],
    ['sudo ./x.sh\nsudo() { :; }', []],
    // `command`, `builtin`, a full path and another program pass the function by.
    ['sudo() { command sudo "$@"; }\ncommand sudo ./x.sh\n/usr/bin/sudo ./y.sh', ['2 script-process x.sh', '3 script-process y.sh']],
    ['bash() { :; }\nenv bash x.sh\nexec bash y.sh', ['2 script-process x.sh', '3 script-process y.sh']],
    ['source() { :; }\nbuiltin source x.sh\ncommand source y.sh', ['2 script-process x.sh', '3 script-process y.sh']],
  ]);
  describe('in bats', () => {
    table([['@test "t" {\n  run source ./x.sh\n}', ['2 script-process x.sh']], ['run() { :; }\n@test "t" {\n  run ./x.sh\n}', []]], 'app/a.bats');
  });
  // zsh needs no `;` before the brace, and the grammar gives an error for that.
  describe('in zsh', () => {
    table([
      ['sudo() { : }\nsudo ./x.sh', []],
      ['function source { : }\nsource ./x.sh\n. ./y.sh', ['3 script-process y.sh']],
    ], 'app/a.zsh');
  });
});

describe('a list of zsh in brackets', () => {
  table([
    ['l=(\n  a/x.zsh(N)\n  b/y.zsh(N)\n  /opt/{b,c}/bin(N)\n)', []],
    ['source a/x.zsh(N)', ['1 script-process a/x.zsh']],
    ['for f (a/x.sh b/y.sh) source $f', ['1 computed $f']],
    ['for f (a/x.sh $(./y.sh)) :', ['1 script-process y.sh']],
    ['f=a/x.sh\nfor f (b/y.sh) :\nsource $f', ['3 computed $f']],
    // The first line of many plugins, which gives `$0` a value.
    ['0="${${(M)0:#/*}:-$PWD/$0}"\n0=a/x.sh', []],
    ['for f (a/x.sh) { : }\n(./y.sh)', ['2 script-process y.sh']],
  ], 'app/a.zsh');
});

// Every option of every word, alone and with a value that would be a path of its own: the command behind it stays the use.
describe('the options of the words that run another command', () => {
  const words = {
    sudo: { flags: '-A -b -B -E -H -k -n -N -P -S -s --askpass --background --bell --preserve-env --set-home --reset-timestamp --no-update --non-interactive --preserve-groups --stdin --shell --preserve-env=A', values: '-C -g -p -r -t -T -u --close-from --group --prompt --role --type --command-timeout --user' },
    env: { flags: '-i -v - --ignore-environment --debug --list-signal-handling --block-signal --block-signal=INT --default-signal=INT --ignore-signal=INT', values: '-u -a --unset --argv0' },
    'command time': { flags: '-p -a -v -q --portability --append --verbose --quiet', values: '-o -f --output --format' },
    timeout: { flags: '-f -p -v --foreground --preserve-status --verbose', values: '-k -s --kill-after --signal', first: '5 ' },
    nice: { flags: '-5 --5 -+5 -n5', values: '-n --adjustment' },
    nohup: { flags: '', values: '' },
    exec: { flags: '-c -l', values: '-a' },
    command: { flags: '-p', values: '' },
    xargs: { flags: '-0 -o -p -r -t -x -e -i -l -eEND -l2 --null --open-tty --interactive --no-run-if-empty --show-limits --verbose --exit --eof --replace --max-lines --max-lines=2', values: '-a -d -E -I -L -n -P -s --arg-file --delimiter --max-args --max-procs --max-chars --process-slot-var' },
  };
  for (const [word, { flags, values, first = '' }] of Object.entries(words)) {
    it(word, async () => {
      const alone = flags.split(' ').filter(Boolean);
      const taking = values.split(' ').filter(Boolean).flatMap((v) => [`${v} ./no.sh`, v.startsWith('--') ? `${v}=./no.sh` : `${v}./no.sh`]);
      const lines = ['', '--', ...alone, ...taking].map((option) => `${word} ${option} ${first}./x.sh`);
      assert.deepEqual(await shellUses(lines.join('\n')), lines.map((_, i) => `${i + 1} script-process x.sh`));
      const refused = `${word} --no-such-option ${first}./x.sh\n${word} -${word === 'nohup' ? 'a' : 'Z'} ${first}./x.sh`;
      assert.deepEqual(await shellUses(refused), []);
    });
  }
  const interpreters = [
    ['bash', './x.sh', '-e -x --debug --debugger --login --noediting --noprofile --norc --posix --restricted --verbose --xtrace', '-o -O +o --rcfile --init-file'],
    ['python3', './x.py', '-u -B -b -d -E -i -I -O -P -q -s -S -x', '-W -X --check-hash-based-pycs'],
    ['node', './x.mjs', '--no-warnings --test --check --max-old-space-size=1', '-r --require --import --loader --experimental-loader -C --conditions --env-file --env-file-if-exists --disable-warning --dns-result-order --icu-data-dir --redirect-warnings --unhandled-rejections --test-concurrency --test-global-setup --title --input-type --test-reporter --test-reporter-destination --test-name-pattern --watch-path --inspect-port'],
  ];
  for (const [word, file, flags, values] of interpreters) {
    it(word, async () => {
      const lines = ['', '--', ...flags.split(' '), ...values.split(' ').map((v) => `${v} ${file.replace('x', 'no')}`)].map((option) => `${word} ${option} ${file}`);
      assert.deepEqual(await shellUses(lines.join('\n')), lines.map((_, i) => `${i + 1} script-process ${file.slice(2)}`));
    });
  }
  it('no program runs', async () => {
    const lines = [...'-m -c -h -V -um -qc'.split(' ').map((o) => `python3 ${o} x.py`), ...'-e -p -pe -h -v --eval --print --run --eval=1'.split(' ').map((o) => `node ${o} x.js`), ...'-c -s -ec --help --version'.split(' ').map((o) => `bash ${o} x.sh`)];
    assert.deepEqual(await shellUses(lines.join('\n')), []);
  });
});

describe('a loop that follows the links to the script', () => {
  const loop = (after) => `S="\${BASH_SOURCE[0]}"\nwhile [ -h "$S" ]; do\nD=$(dirname "$S")\nS=$(readlink "$S")\n[[ $S != /* ]] && S="$D/$S"\ndone\n${after}`;
  table([
    [loop('D=$(dirname "$S")\nf() { . "$D/x.sh"; . "$(dirname "$S")/y.sh"; }\nf'), ['8 script-file x.sh', '8 script-file y.sh']],
    // Nothing is given again behind the loop, or something else is.
    [loop('f() { . "$D/x.sh"; }\nf'), ['7 computed "$D/x.sh"']],
    [loop('D=$(dirname "$S")\nf() { . "$D/x.sh"; }\nD=/opt\nf'), ['8 computed "$D/x.sh"']],
    // The function can run inside the loop.
    [`f() { . "$D/x.sh"; }\n${loop('D=$(dirname "$S")').replace('do\n', 'do\nf\n')}`, ['1 computed "$D/x.sh"']],
    // One loop in another, and one behind them.
    [loop('D=$(dirname "$S")\nf() { . "$D/x.sh"; }').replace('do\n', 'do\nwhile [ -h "$S" ]; do D=a; done\nwhile [ -h "$S" ]; do D=b; done\n').replace('done\nD', 'done\nwhile [ -h "$S" ]; do D=c; done\nD'), ['11 script-file x.sh']],
  ]);
});

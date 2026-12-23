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
  ];
  for (const [name, code, commands] of inputs) {
    it(name, async () => {
      const done = await work(code);
      assert.ok(done.commands >= commands, `${done.commands} commands`);
      assert.ok(done.visits <= 6 * done.nodes + 100, `${done.visits} visits for ${done.nodes} nodes`);
    });
  }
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
  it('a stray keyword says the structure is lost', async () => {
    assert.deepEqual(await dots('D=x\ncd ..\nfi\n. ./y.sh\n. "$(dirname "$0")/z.sh"', 'app/a.zsh'), ['4 computed ./y.sh', '5 script-file z.sh']);
  });
});

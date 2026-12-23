// Scripts that make a value or a folder grow with every line: what is too long to be a path is computed, and the read neither throws nor grows with the square of the file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractorForLanguage } from '@chrisdudek/runes/relations';
import { parsedFile, withParsedFile } from '../../helpers/tree-sitter.mjs';
import { assertLinear, counted } from '../../helpers/work.mjs';

const uses = (code, count = (fn) => ({ value: fn() })) => withParsedFile('a.sh', code, (tree) => count(() => extractorForLanguage('bash').uses(parsedFile('a.sh', code, tree, 'bash'))));
const read = async (code) => (await uses(code)).value.map((u) => `${u.candidates[0].callForm} ${u.candidates[0].specifier}`);

test('a variable doubled line by line makes no path', async () => {
  assert.deepEqual(await read(`a=xxxxxxxx\n${'a=$a$a\n'.repeat(40)}source $a/x.sh\n`), ['computed $a/x.sh']);
  assert.deepEqual(await read(`a=${'b'.repeat(2000)}\nsource ${'$a'.repeat(3)}/x.sh\n`), [`computed ${'$a'.repeat(3)}/x.sh`]);
});

test('a path of up to 4096 characters is still a path', async () => {
  const folder = 'b'.repeat(4000);
  assert.deepEqual(await read(`a=${folder}\nsource $a/x.sh\n`), [`script-process ${folder}/x.sh`]);
});

test('a folder that grows with every cd is read in proportion to the script', async () => {
  const run = (n) => () => uses(`${'cd abcdefgh\n'.repeat(n)}. ./y.sh\n`, counted);
  await assertLinear(run(1000), run(8000));
  assert.deepEqual(await read(`${'cd abcdefgh\n'.repeat(1000)}. ./y.sh\n`), ['computed ./y.sh']);
});

test('a word that holds words that hold words is read once', async () => {
  const run = (n) => () => uses(`${'<('.repeat(n)}a${')'.repeat(n)}\n`, counted);
  await assertLinear(run(250), run(2000));
  assert.deepEqual(await read('<(<(./a/b.sh))\n'), ['script-process a/b.sh', 'computed <(./a/b.sh)', 'computed <(<(./a/b.sh))']);
});

// A broken tree can read the words of a comment as a command: `then` behind `(( … ))` of zsh takes the `#` of the next line.
const damaged = (line) => `if ! (( $+REPLY )); then\n    ${line}\nfi\n`;

test('a word of a comment line is no use, also where the tree is broken', async () => {
  for (const line of ['# ./x.sh is not there', '# . ./x.sh', '# bash x.sh', '#./x.sh or ./y.sh', '# <(cat ./x.sh)']) assert.deepEqual(await read(damaged(line)), [], line);
  // `\\` at the end of a line continues nothing, and neither does `\` in front of a CRLF.
  for (const end of ['\\\\\n', '\\\r\n']) assert.deepEqual(await read(damaged('# ./x.sh').replace('then\n', `then ${end}`)), [], JSON.stringify(end));
  assert.deepEqual(await read(`x=1\n${damaged('# ./x.sh')}./y.sh\n`), ['script-process y.sh']);
});

// What a string, an expansion or a pattern that began above runs on a line that starts with `#`.
const RUNS = [
  'echo "a\n# $(./x.sh)"\n',
  'echo "a\n#"; ./x.sh\n',
  "echo 'a\n#'; ./x.sh\n",
  "echo $'a\n#'; ./x.sh\n",
  'echo `echo\n#`; ./x.sh\n',
  'cat <<E\n# $(./x.sh)\nE\n',
  'cat <<E\n# `./x.sh`\nE\n',
  'echo a\\\n#b; ./x.sh\n',
  'echo ${v:-a\n#}; ./x.sh\n',
  'echo ${v:-a\n# <(./x.sh)}\n',
  'echo ${v:-a\n# >(./x.sh)}\n',
  'echo "a\n# ${ ./x.sh; }"\n',
  'cat <<E\n# ${ ./x.sh; }\nE\n',
  'case x in @(a|\n#b)) ./x.sh;; esac\n',
];

test('a line that starts with # and still runs a command keeps its use', async () => {
  for (const code of [...RUNS, '[[ x != @(a|\n#b) ]] && ./x.sh\n', 'a[1\n#2]=3; ./x.sh\n']) assert.deepEqual(await read(code), ['script-process x.sh'], code);
});

test('such a line keeps its use in a broken file too', async () => {
  for (const code of RUNS) assert.deepEqual(await read(`${code}${damaged('# ./y.sh')}`), ['script-process x.sh'], code);
});

test('the comment lines of a long script are found in proportion to it', async () => {
  const run = (n) => () => uses(`${'# a\n./x.sh\n'.repeat(n)}${damaged(':')}`, counted);
  await assertLinear(run(500), run(4000));
  assert.equal((await read(`${'# a\n./x.sh\n'.repeat(500)}`)).length, 500);
});

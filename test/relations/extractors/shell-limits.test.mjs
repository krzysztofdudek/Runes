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

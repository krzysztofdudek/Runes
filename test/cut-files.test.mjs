// Files broken off where somebody is still typing: the parse of each ends.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CHILD = fileURLToPath(new URL('./helpers/parse-once.mjs', import.meta.url));

const parseOnce = (language, text) => new Promise((resolve) => {
  const child = execFile(process.execPath, [CHILD, language], { timeout: 20_000, killSignal: 'SIGKILL' }, (error, stdout, stderr) => resolve(error?.killed ? 'killed' : stdout || stderr));
  child.stdin.end(text);
});

describe('the parse of a file broken off here ends', { concurrency: 4 }, () => {
  const rows = [
    ['kotlin', 'val b = 1\n@A'],
    ['kotlin', 'class A {\n  val b: Int\n  @B'],
    ['kotlin', 'class A {\n  val b: Int\n  @get:B(1, '],
    ['kotlin', 'class A {\n  var b = 1\n  @B(1)'],
    ['kotlin', 'public class A\n  @'],
  ];
  for (const [language, text] of rows) test(`${language} ${JSON.stringify(text)}`, async () => assert.equal(await parseOnce(language, text), `ended ${text.length}`));
});

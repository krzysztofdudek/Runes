// Files broken off where somebody is still typing, and texts that once took their readers minutes: the parse and the reading of each end.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CHILD = fileURLToPath(new URL('./helpers/parse-once.mjs', import.meta.url));

const readOnce = (language, text) => new Promise((resolve) => {
  const child = execFile(process.execPath, [CHILD, language], { timeout: 20_000, killSignal: 'SIGKILL' }, (error, stdout, stderr) => resolve(error?.killed ? 'killed' : stdout || stderr));
  child.stdin.end(text);
});

describe('reading this file ends', { concurrency: 4 }, () => {
  const rows = [
    ['kotlin', 'val b = 1\n@A'],
    ['kotlin', 'class A {\n  val b: Int\n  @B'],
    ['kotlin', 'class A {\n  val b: Int\n  @get:B(1, '],
    ['kotlin', 'class A {\n  var b = 1\n  @B(1)'],
    ['kotlin', 'public class A\n  @'],
  ];
  const longName = Array.from({ length: 4000 }, (_, i) => `a${i}`).join('.');
  rows.push(['csharp', `class A { int B() { return ${longName}; } }`], ['csharp', `file class C { }\nclass A { int B() { return ${longName}; } }`]);
  for (const [language, text] of rows) test(`${language} ${JSON.stringify(text.length > 80 ? `${text.slice(0, 80)}…` : text)}`, async () => assert.equal(await readOnce(language, text), `ended ${text.length}`));
});

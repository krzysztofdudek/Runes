// The long trials run by hand for minutes; here each takes one small input, so a change of Runes that breaks them is seen at once.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(path.join(tmpdir(), 'runes-trials-'));
after(() => rmSync(dir, { recursive: true, force: true }));
// macOS has no program `timeout`, and the one of Windows is another. This one refuses everything, so a trial that needs it is red on Linux too.
const bin = path.join(dir, 'bin');
mkdirSync(bin);
writeFileSync(path.join(bin, 'timeout'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
const env = { ...process.env };
const PATH = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
env[PATH] = `${bin}${path.delimiter}${env[PATH]}`;
const run = (script, ...args) => new Promise((resolve) => {
  execFile(process.execPath, [fileURLToPath(new URL(`../scripts/${script}`, import.meta.url)), ...args], { timeout: 120_000, env }, (error, stdout, stderr) => resolve({ code: error === null ? 0 : (error.code ?? error.signal), out: stdout + stderr }));
});

test('the stall trial reads the inputs it is told to', async () => {
  const r = await run('stall-trial.mjs', 'json', '--only', '^nest array', '--sizes', '1024,2048');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^inputs [1-9]/m, r.out);
  assert.doesNotMatch(r.out, /FAILED/, r.out);
});

test('the cut trial reads one text again', async () => {
  const file = path.join(dir, 'a.json');
  writeFileSync(file, '{"a": [1, ');
  const r = await run('cut-trial.mjs', 'text', 'json', file);
  assert.equal(r.code, 0, r.out);
  assert.notEqual(r.out, '');
});

test('the coverage of a part that counted nothing is red, never taken for a whole', async () => {
  const empty = path.join(dir, 'empty');
  mkdirSync(empty);
  const r = await run('coverage.mjs', 'whole', empty);
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /holds nothing of its part/);
});

// The one test of `node scripts/coverage.mjs whole`: lays what the parts of the suite counted where Node collects the coverage of this run.
import assert from 'node:assert/strict';
import { copyFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

test('the coverage of every part is taken in', () => {
  let taken = 0;
  for (const folder of JSON.parse(process.env.RUNES_COVERAGE_PARTS)) {
    const files = readdirSync(folder).filter((f) => f.endsWith('.json'));
    assert.ok(files.length > 0, `${folder} holds nothing of its part`);
    // Node takes a file by the form of its name, which holds a process number; two parts may share one.
    for (const f of files) copyFileSync(path.join(folder, f), path.join(process.env.NODE_V8_COVERAGE, `coverage-${900_000_000 + taken++}-${Date.now()}-0.json`));
  }
});

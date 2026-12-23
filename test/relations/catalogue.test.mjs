// The relation reference catalogue (reference/relations/<language>/<id>.md) and the matrix suites that run it (extractors/*-name-resolution-matrix.test.mjs, one runCase('<id>') per case) correspond one to one: every case is run by exactly one test and every runCase names a case of its own language. Each case is well formed: its frontmatter, its files and its expectation parse, and its id is its file name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listCases, loadCaseDoc } from './reference-case-runner.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const cases = listCases();

// One line per language: a piece of work changes the line of its language alone.
const PER_LANGUAGE = {
  bash: 99,
  c: 8,
  cpp: 32,
  css: 169,
  csharp: 320,
  go: 25,
  html: 146,
  java: 76,
  javascript: 10,
  kotlin: 77,
  less: 127,
  php: 68,
  python: 114,
  ruby: 38,
  rust: 207,
  scss: 146,
  swift: 125,
  typescript: 197,
  zsh: 4,
};

test('the catalogue holds these cases of each language', () => {
  const found = Object.fromEntries(Object.keys(PER_LANGUAGE).map((language) => [language, 0]));
  for (const c of cases) found[c.language] = (found[c.language] ?? 0) + 1;
  assert.deepEqual(found, PER_LANGUAGE);
});

test('every case parses, and its id and language match its path', () => {
  for (const c of cases) {
    const text = readFileSync(c.mdPath, 'utf8');
    assert.match(text, new RegExp(`^---\\nid: ${c.id}\\n`), `${c.mdPath}: frontmatter id`);
    const doc = loadCaseDoc(c.id, c.mdPath);
    assert.equal(doc.language, c.language, `${c.id}: frontmatter language`);
  }
});

test('every case is run by exactly one matrix test, and every runCase names a case', () => {
  const dir = path.join(here, 'extractors');
  const runs = new Map();
  for (const f of readdirSync(dir).filter((n) => n.endsWith('-name-resolution-matrix.test.mjs'))) {
    for (const m of readFileSync(path.join(dir, f), 'utf8').matchAll(/runCase\('([^']+)'\)/g)) {
      runs.set(m[1], [...(runs.get(m[1]) ?? []), f]);
    }
  }
  const ids = new Set(cases.map((c) => c.id));
  assert.deepEqual([...runs.keys()].filter((id) => !ids.has(id)), [], 'runCase of an id with no catalogue case');
  assert.deepEqual(cases.filter((c) => !runs.has(c.id)).map((c) => c.id), [], 'catalogue cases no matrix test runs');
  assert.deepEqual([...runs].filter(([, fs]) => fs.length > 1).map(([id]) => id), [], 'cases run more than once');
});

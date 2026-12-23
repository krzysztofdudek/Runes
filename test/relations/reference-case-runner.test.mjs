// The two forms of a fence in a case file (see reference-case-runner.mjs and reference/relations/_reference-schema.yaml).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadCaseDoc, caseEdges } from './reference-case-runner.mjs';

const dir = mkdtempSync(path.join(tmpdir(), 'runes-runner-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const fence = (head, code = '') => `\`\`\`${head}\n${code}\`\`\`\n`;
function load(id, ...fences) {
  const mdPath = path.join(dir, `${id}.md`);
  writeFileSync(mdPath, `---\nid: ${id}\nlanguage: typescript\ncategory: import\nexpectation: edge\ncites: "x"\n---\n\n## Rule\n\nx\n\n## Files\n\n${fences.join('\n')}\n## Expect\n\n- r/app/m.ts:1 -> node:img\n`);
  return loadCaseDoc(id, mdPath);
}

test('an asset fence is a file that is owned and never parsed, whatever its ending, and an import can reach it', async () => {
  const doc = load(
    'asset',
    fence('ts path=r/app/m.ts', 'import a from "../img/a.ts";\n'),
    // Parsed, this file would give an edge of its own to node lib.
    fence('asset path=r/img/a.ts', 'import "../lib/x";\n'),
    fence('asset path=r/img/a.png'),
    fence('asset path=r/img/a.unknown owner=other'),
    fence('ts path=r/lib/x.ts', 'export {};\n'),
  );
  assert.deepEqual(doc.files.map((f) => f.path), ['r/app/m.ts', 'r/lib/x.ts']);
  assert.deepEqual(doc.assets.map((f) => [f.path, f.owner]), [['r/img/a.ts', 'img'], ['r/img/a.png', 'img'], ['r/img/a.unknown', 'other']]);
  for (const through of ['disk', 'view']) assert.deepEqual(await caseEdges(doc, through), [{ fromFile: 'r/app/m.ts', line: 1, owner: 'img' }], through);
});

test('a path with a space is written in quotes, in both forms of a fence', async () => {
  const doc = load('quoted', fence('ts path="r/app dir/b c.ts" owner=app', 'export {};\n'), fence('ts path=r/app/m.ts', 'import "../img/a b.png";\n'), fence('asset path="r/img/a b.png"'));
  assert.deepEqual(doc.files.map((f) => f.path), ['r/app dir/b c.ts', 'r/app/m.ts']);
  assert.deepEqual(doc.assets.map((f) => f.path), ['r/img/a b.png']);
  assert.deepEqual(await caseEdges(doc), [{ fromFile: 'r/app/m.ts', line: 1, owner: 'img' }]);
});

test('a .css, a .scss and a .less file are sources, and any other unknown ending still throws', () => {
  const doc = load('styles', fence('css path=r/app/a.css'), fence('scss path=r/app/b.scss'), fence('less path=r/app/c.less'));
  assert.deepEqual(doc.files.map((f) => f.language), ['css', 'scss', 'less']);
  assert.throws(() => load('unknown', fence('ts path=r/app/m.ts'), fence('sass path=r/app/a.sass')), /no language for extension '\.sass'/);
});

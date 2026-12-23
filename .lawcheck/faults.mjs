// Plants the mistakes that the law must catch, and beside each a correct neighbour that must pass. `node .lawcheck/faults.mjs` works in copies in the system's temporary directory and never touches this checkout. It exits 1 when a mistake passes, is caught by another rule than the one meant, or a correct neighbour is refused.
import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R = 'src/relations/';
const X = `${R}extractors/`;
const DOCUMENT = 'docs/architecture.md';
const LAW = '.lawcheck/law.yaml';
const USE = 'forbidden-use';

// Files the design names and nobody has built yet. A copy gets an empty one, so that a mistake can point at it.
const DESIGNED = ['css', 'css-text', 'css-urls', 'css-resolve', 'css-url-resolve', 'scss', 'scss-loads', 'scss-resolve', 'style-package', 'style-project', 'css-less-shared', 'less', 'less-text', 'less-loads', 'less-urls', 'less-from', 'less-resolve', 'less-file-resolve', 'html', 'html-address', 'html-templates', 'html-resolve', 'html-module-resolve', 'swift', 'swift-syntax', 'swift-declares', 'swift-scope', 'swift-uses', 'swift-imports', 'swift-macros', 'swift-environment', 'swift-facts', 'swift-manifest', 'swift-modules-resolve', 'swift-types-resolve', 'swift-resolve'].map((name) => `${X}${name}.mts`).concat(`${R}embedded-views.mts`);

const load = (path) => `import '${path}';`;
const mistake = (file, code, caught) => ({ file, code, caught });
const correct = (file, code) => ({ file, code, caught: undefined });

const LISTS = [
  mistake('src/version.mts', load('./cli/table.mjs'), USE), correct('src/version.mts', 'export const x = 1;'),
  mistake('src/grammars/new.mts', load('../ast/walk.mjs'), USE), correct('src/grammars/new.mts', load('./manifest.mjs')),
  mistake('src/grammars/languages.mts', load('./build.mjs'), USE), correct('src/grammars/languages.mts', load('../version.mjs')),
  mistake('src/grammars/index.mts', load('../cli/table.mjs'), USE), correct('src/grammars/index.mts', load('./build.mjs')),
  mistake('src/grammars/build.mts', load('../fs/atomic.mjs'), USE), correct('src/grammars/build.mts', load('./languages.mjs')),
  mistake('src/ast/new.mts', load('../grammars/build.mjs'), USE), correct('src/ast/new.mts', load('../grammars/languages.mjs')),
  mistake('src/ast/walk.mts', load('../grammars/index.mjs'), USE),
  mistake(`${R}index.mts`, load('../cli/table.mjs'), USE), correct(`${R}index.mts`, load('./embedded-views.mjs')),
  mistake(`${R}resolve-path.mts`, load('./extractors/css.mjs'), USE), correct(`${R}resolve-path.mts`, load('./extractors/css-resolve.mjs')),
  mistake(`${R}resolver.mts`, load('./resolve-path.mjs'), USE), correct(`${R}resolver.mts`, load('./extractors/types.mjs')),
  mistake(`${R}repo-layout.mts`, load('./extractors/php.mjs'), USE), correct(`${R}repo-layout.mts`, load('./extractors/go-resolve.mjs')),
  mistake(`${R}symbol-table.mts`, load('./extractors/types.mjs'), USE), correct(`${R}symbol-table.mts`, 'export const x = 1;'),
  mistake(`${R}diagnostics.mts`, load('./file-view.mjs'), USE), correct(`${R}diagnostics.mts`, 'export const x = 1;'),
  mistake(`${R}file-view.mts`, load('./diagnostics.mjs'), USE), correct(`${R}file-view.mts`, load('./exact-case.mjs')),
  mistake(`${R}embedded-views.mts`, load('./extractors/typescript.mjs'), USE), correct(`${R}embedded-views.mts`, load('node:path')),
  mistake(`${R}embedded-views.mts`, load('./extractors/html-resolve.mjs'), USE),
  mistake(`${R}embedded-views.mts`, load('./file-view.mjs'), USE),
  mistake(`${X}html.mts`, load('../embedded-views.mjs'), USE),
  mistake(`${R}resolve-path.mts`, load('./embedded-views.mjs'), USE),
  mistake(`${X}html-resolve.mts`, load('./html.mjs'), USE), correct(`${X}html-resolve.mts`, `${load('../embedded-views.mjs')}\n${load('./bundler-alias.mjs')}`),
  correct(`${X}html-module-resolve.mts`, `${load('../embedded-views.mjs')}\n${load('./html-resolve.mjs')}`),
  mistake(`${X}registry.mts`, load('./go-resolve.mjs'), USE), correct(`${X}registry.mts`, load('./css.mjs')),
  mistake(`${X}new.mts`, load('../resolver.mjs'), USE), correct(`${X}new.mts`, load('../../ast/walk.mjs')),
  mistake(`${X}go.mts`, load('./go-resolve.mjs'), USE), correct(`${X}go.mts`, load('./scope-walk.mjs')),
  mistake(`${X}css-urls.mts`, load('./css-resolve.mjs'), USE), correct(`${X}css-urls.mts`, load('./css-text.mjs')),
  mistake(`${X}css-text.mts`, load('./style-project.mjs'), USE), correct(`${X}css-text.mts`, load('./lines.mjs')),
  mistake(`${X}ruby.mts`, load('../file-view.mjs'), USE), correct(`${X}ruby.mts`, load('./ruby-resolve.mjs')),
  mistake(`${X}new-shared.mts`, load('./go.mjs'), USE), correct(`${X}new-shared.mts`, load('./lines.mjs')),
  mistake(`${X}go-resolve.mts`, load('./go.mjs'), USE), correct(`${X}go-resolve.mts`, load('../file-view.mjs')),
  mistake(`${X}csharp-resolve.mts`, load('../resolver.mjs'), USE), correct(`${X}csharp-resolve.mts`, load('../symbol-table.mjs')),
  mistake(`${X}csharp-reach.mts`, load('../symbol-table.mjs'), USE), correct(`${X}csharp-reach.mts`, load('./csharp-msbuild.mjs')),
  mistake(`${X}css-resolve.mts`, load('./css-text.mjs'), USE), correct(`${X}css-resolve.mts`, load('./style-project.mjs')),
  mistake(`${X}css-url-resolve.mts`, load('./bundler-alias.mjs'), USE), correct(`${X}css-url-resolve.mts`, load('./style-package.mjs')),
  mistake(`${X}css-tool-module.mts`, load('../symbol-table.mjs'), USE), correct(`${X}css-tool-module.mts`, load('./typescript-resolve.mjs')),
  mistake(`${X}style-package.mts`, load('./style-project.mjs'), USE), correct(`${X}style-package.mts`, load('./typescript-resolve.mjs')),
  mistake(`${X}style-project.mts`, load('../symbol-table.mjs'), USE), correct(`${X}style-project.mts`, load('./bundler-alias.mjs')),
  mistake(`${X}less-loads.mts`, load('./less-resolve.mjs'), USE), correct(`${X}less-loads.mts`, `${load('./less-text.mjs')}\n${load('./css-less-shared.mjs')}`),
  mistake(`${X}less-resolve.mts`, load('./less-loads.mjs'), USE), correct(`${X}less-resolve.mts`, `${load('./css-less-shared.mjs')}\n${load('../file-view.mjs')}`),
  mistake(`${X}less-file-resolve.mts`, load('./bundler-alias.mjs'), USE), correct(`${X}less-file-resolve.mts`, load('./less-resolve.mjs')),
  mistake(`${X}css-less-shared.mts`, load('./css-text.mjs'), USE), correct(`${X}css-less-shared.mts`, load('./types.mjs')),
  mistake(`${R}resolve-path.mts`, load('./extractors/less-loads.mjs'), USE), correct(`${R}resolve-path.mts`, load('./extractors/less-resolve.mjs')),
  mistake(`${X}registry.mts`, load('./less-resolve.mjs'), USE), correct(`${X}registry.mts`, load('./less.mjs')),
  mistake(`${X}swift-uses.mts`, load('./swift-resolve.mjs'), USE), correct(`${X}swift-uses.mts`, load('./swift-syntax.mjs')),
  mistake(`${X}swift-declares.mts`, load('./swift-manifest.mjs'), USE), correct(`${X}swift-declares.mts`, load('./swift-facts.mjs')),
  mistake(`${X}swift-resolve.mts`, load('./swift-declares.mjs'), USE), correct(`${X}swift-resolve.mts`, load('./swift-types-resolve.mjs')),
  mistake(`${X}swift-types-resolve.mts`, load('../symbol-table.mjs'), USE), correct(`${X}swift-types-resolve.mts`, load('./swift-facts.mjs')),
  mistake(`${X}swift-modules-resolve.mts`, load('../symbol-table.mjs'), USE), correct(`${X}swift-modules-resolve.mts`, `${load('./swift-manifest.mjs')}\n${load('../file-view.mjs')}`),
  mistake(`${X}swift-facts.mts`, load('./lines.mjs'), USE), correct(`${X}swift-facts.mts`, 'export const x = 1;'),
  mistake(`${X}swift-manifest.mts`, load('./swift-syntax.mjs'), USE), correct(`${X}swift-manifest.mts`, load('../file-view.mjs')),
  mistake(`${R}resolve-path.mts`, load('./extractors/swift-uses.mjs'), USE),
 
  mistake(`${X}registry.mts`, load('./swift-resolve.mjs'), USE),
  mistake(`${X}csharp-reach.mts`, load('./swift-manifest.mjs'), 'languages-apart'), mistake(`${X}kotlin.mts`, load('./swift-facts.mjs'), 'languages-apart'),
  mistake(`${X}swift-manifest.mts`, "import type { Tree } from 'web-tree-sitter';", 'no-tree'), mistake(`${X}swift-resolve.mts`, "import type { Tree } from 'web-tree-sitter';", 'no-tree'),
  mistake(`${X}swift-facts.mts`, "import type { Tree } from 'web-tree-sitter';", 'no-tree'),
  mistake(`${X}swift-modules-resolve.mts`, "import { readFileSync } from 'node:fs';", 'no-disk'), mistake(`${X}swift-resolve.mts`, load('./csharp-project.mjs'), 'languages-apart'),
  mistake(`${R}repo-layout.mts`, load('./extractors/swift-facts.mjs'), USE), correct(`${R}resolve-path.mts`, load('./extractors/swift-resolve.mjs')),
  mistake(`${X}registry.mts`, load('./swift-facts.mjs'), USE), mistake(`${X}lines.mts`, load('./swift-facts.mjs'), USE),
  mistake('src/cli/new.mts', load('../fs/root.mjs'), USE), correct('src/cli/new.mts', load('./table.mjs')),
  mistake('src/mcp/new.mts', load('../testkit/client.mjs'), USE), correct('src/mcp/new.mts', load('../cli/table.mjs')),
  mistake('src/testkit/new.mts', load('../relations/resolver.mjs'), USE), correct('src/testkit/new.mts', load('../mcp/process.mjs')),
  mistake('src/testkit/runtime/new.mts', load('../../cli/table.mjs'), USE), correct('src/testkit/runtime/new.mts', load('../../grammars/manifest.mjs')),
  mistake('src/fs/new.mts', load('../cli/error.mjs'), USE), correct('src/fs/new.mts', load('./atomic.mjs')),
  mistake('test/new.test.mjs', load('../src/cli/table.mts'), USE), correct('test/new.test.mjs', load('../dist/cli/table.mjs')),
  mistake('scripts/new.mjs', load('../src/cli/table.mts'), USE), correct('scripts/new.mjs', load('../dist/cli/table.mjs')),
  mistake('tools/vendor.mjs', load('../dist/version.mjs'), USE), correct('tools/vendor.mjs', load('node:path')),
];

const RULES = [
  mistake(`${X}python-resolve.mts`, "import { readFileSync } from 'node:fs';", 'no-disk'),
  mistake(`${X}java-resolve.mts`, "import { readFile } from 'fs/promises';", 'no-disk'),
  mistake(`${X}php-resolve.mts`, "import { createRequire } from 'node:module';\nconst disk = createRequire(import.meta.url)('node:fs');", 'no-disk'),
  mistake(`${R}repo-layout.mts`, "const disk = process.getBuiltinModule('node:fs');", 'no-disk'),
  mistake(`${X}ruby-resolve.mts`, "import disk = require('node:fs');", 'no-disk'),
  mistake(`${X}include-resolve.mts`, 'const disk = await import(`node:fs`);', 'no-disk'),
  mistake(`${X}bundler-alias.mts`, "import { createRequire } from 'node:module';\nconst found = createRequire('/repo/a.js').resolve('vite');", 'no-disk'),
  mistake(`${X}csharp-project.mts`, "import { diskFileView as disk } from '../file-view.mjs';", 'no-disk'),
  mistake(`${X}csharp-reach.mts`, "import * as views from '../file-view.mjs';\nconst disk = views['diskFileView']('/repo', false);", 'no-disk'),
  mistake(`${X}typescript-resolve.mts`, "const { diskFileView } = await import('../file-view.mjs');", 'no-disk'),
  correct(`${X}csharp-project.mts`, "// the public function makes diskFileView\nimport type { FileView as Listed } from '../file-view.mjs';"),
  correct(`${R}resolve-path.mts`, "import { diskFileView as disk } from './file-view.mjs';"),
  correct(`${X}python-resolve.mts`, "// node:fs stays in file-view.mts\nconst note = \"import 'node:fs'\";\nimport posix from 'node:path';"),
  correct(`${X}java-resolve.mts`, "import type { Stats } from 'node:fs';"),
  correct(`${R}exact-case.mts`, "import { statSync } from 'node:fs';"),

  mistake('src/grammars/manifest.mts', "import https from 'node:https';", 'no-network'),
  mistake('src/mcp/server.mts', "const answer = await fetch('https://example.com');", 'no-network'),
  mistake('src/testkit/client.mts', "const socket = new WebSocket('wss://example.com');", 'no-network'),
  mistake('src/fs/lock.mts', "const get = fetch;\nconst answer = await get('https://example.com');", 'no-network'),
  mistake('src/testkit/git.mts', "const answer = await globalThis['fetch']('https://example.com');", 'no-network'),
  mistake('src/mcp/tools.mts', "import { createRequire } from 'node:module';\nconst load = createRequire(import.meta.url);\nconst https = load('node:https');", 'no-network'),
  correct('src/fs/lock.mts', 'export type Fetch = typeof fetch;'),
  correct('src/grammars/manifest.mts', "const kind = 'fetch';\nconst fetched = (view: { fetch(): string }) => view.fetch();"),
  correct('src/grammars/build.mts', "const answer = await fetch('https://example.com');"),

  mistake('src/grammars/installed.mts', "import ts from 'typescript6';", 'built-ins-only'),
  mistake(`${X}lines.mts`, "import { type Node } from 'web-tree-sitter';", 'built-ins-only'),
  mistake('src/cli/usage.mts', "export { z } from 'zod';", 'built-ins-only'),
  mistake('src/grammars/build.mts', "const yaml = await import('yaml');", 'built-ins-only'),
  mistake('src/cli/table.mts', "import '../../node_modules/yaml/dist/index.js';", 'built-ins-only'),
  mistake('tools/vendor.mjs', "import { parse } from 'yaml';", 'built-ins-only'),
  correct('src/grammars/installed.mts', "import { gunzipSync } from 'node:zlib';"),
  correct(`${X}lines.mts`, "import type { Tree } from 'web-tree-sitter';"),
  correct('src/cli/usage.mts', "// import ts from 'typescript6'\nconst curry = (a: string) => (b: string) => a + b;\nexport const c = curry('a')('yaml');"),

  mistake('src/new.mts', 'export const x = 1;', 'known-part'),
  mistake('src/new/thing.mts', 'export const x = 1;', 'known-part'),
  mistake(`${R}new.mts`, 'export const x = 1;', 'known-part'),
  mistake('src/cli/helper.ts', 'export const x = 1;', 'known-part'),
  mistake('scripts/helper.ts', 'export const x = 1;', 'untyped-file'),
  correct('src/fs/more.mts', 'export const x = 1;'),

  mistake('src/ast/parser.mts', "import { spawn } from 'node:child_process';", 'no-program'),
  mistake('src/cli/output.mts', "const { execFile } = await import('node:child_process');", 'no-program'),
  mistake('src/cli/parse.mts', "import cluster from 'node:cluster';", 'no-program'),
  mistake('src/version.mts', "import run = require('node:child_process');", 'no-program'),
  correct('src/ast/parser.mts', "const found = /x/.exec('x');"),
  correct('src/mcp/process.mts', "import { fork } from 'node:child_process';"),

  mistake(`${X}rust-resolve.mts`, "import type { Node } from 'web-tree-sitter';", 'no-tree'),
  mistake(`${X}scss-resolve.mts`, "import type { Tree } from 'web-tree-sitter';", 'no-tree'),
  mistake(`${X}less-resolve.mts`, "import type { Tree } from 'web-tree-sitter';", 'no-tree'), correct(`${X}less-text.mts`, "import type { Node } from 'web-tree-sitter';"),
  correct(`${X}rust.mts`, "import type { Tree } from 'web-tree-sitter';"),
  correct(`${X}scss-resolve.mts`, load('./style-package.mjs')),

  mistake(`${X}kotlin.mts`, load('./java.mjs'), 'languages-apart'),
  mistake(`${X}ruby.mts`, load('./rust-resolve.mjs'), 'languages-apart'),
  mistake(`${X}php.mts`, load('./ruby.mjs'), 'languages-apart'),
  mistake(`${X}css.mts`, load('./scss-loads.mjs'), 'languages-apart'),
  mistake(`${X}css-resolve.mts`, load('./scss-resolve.mjs'), 'languages-apart'),
  mistake(`${X}less-urls.mts`, load('./css-text.mjs'), 'languages-apart'), correct(`${X}less-urls.mts`, load('./less-text.mjs')),
  mistake(`${X}less-resolve.mts`, load('./css-resolve.mjs'), 'languages-apart'), mistake(`${X}less-resolve.mts`, load('./style-project.mjs'), 'languages-apart'),
  mistake(`${X}less-resolve.mts`, load('./style-package.mjs'), 'languages-apart'), mistake(`${X}less-file-resolve.mts`, load('./typescript-resolve.mjs'), 'languages-apart'),
  mistake(`${X}css-url-resolve.mts`, load('./less-file-resolve.mjs'), 'languages-apart'), mistake(`${X}scss-loads.mts`, load('./less-text.mjs'), 'languages-apart'),
  mistake(`${X}style-project.mts`, load('./csharp-project.mjs'), 'languages-apart'),
  mistake(`${X}style-package.mts`, load('./go-resolve.mjs'), 'languages-apart'),
  mistake(`${X}html-resolve.mts`, load('./typescript-resolve.mjs'), 'languages-apart'),
  correct(`${X}kotlin.mts`, `${load('./kotlin-recover.mjs')}\n${load('./jvm-same-package.mjs')}`),
  correct(`${X}scss.mts`, load('./css-urls.mjs')),
  correct(`${X}scss-resolve.mts`, load('./css-resolve.mjs')),
  correct(`${X}typescript-resolve.mts`, load('./bundler-alias.mjs')),

  mistake(`${R}resolver.mts`, load('./extractors/go-resolve.mjs'), 'resolver-languages'),
  correct(`${R}resolver.mts`, load('./extractors/csharp-reach.mjs')),

  { file: DOCUMENT, change: (text) => text.replaceAll('`no-tree`', 'no-tree'), caught: 'law-in-document' },
  { file: DOCUMENT, change: (text) => `${text}\nOne more sentence.\n`, caught: undefined },
  { file: LAW, change: (text) => `${text}  stray:\n    paths: ["stray/**"]\n`, caught: 'law-in-document' },
  { file: LAW, change: (text) => `${text}# One more comment.\n`, caught: undefined },
];

const CASES = [...LISTS, ...RULES];

/** Puts each case into the first copy where its file is still free. Mistakes and correct files never share a copy. */
function copiesFor(cases) {
  const copies = [];
  for (const one of cases) {
    const wanted = one.caught === undefined;
    let copy = copies.find(({ correct: kind, files }) => kind === wanted && !files.has(one.file));
    if (!copy) copies.push(copy = { correct: wanted, files: new Map() });
    copy.files.set(one.file, one);
  }
  return copies;
}

const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 })
  .split('\0').filter((path) => path !== '' && !path.startsWith('reference/') && !path.startsWith('corpus/') && existsSync(join(ROOT, path)));

function plant(dir, { files }) {
  for (const path of listed) {
    mkdirSync(join(dir, dirname(path)), { recursive: true });
    copyFileSync(join(ROOT, path), join(dir, path));
  }
  for (const path of DESIGNED) if (!existsSync(join(dir, path))) writeFileSync(join(dir, path), 'export {};\n');
  for (const [path, { code, change }] of files) {
    const at = join(dir, path);
    const before = existsSync(at) ? readFileSync(at, 'utf8') : '';
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, change ? change(before) : `${before}\n${code}\n`);
  }
  execFileSync('git', ['init', '-q'], { cwd: dir });
}

const check = (dir, paths) => new Promise((done, fail) => {
  execFile('lawcheck', ['check', ...paths, '--json'], { cwd: dir, maxBuffer: 1 << 26 }, (error, stdout) => {
    const report = stdout.startsWith('{') ? JSON.parse(stdout) : undefined;
    if (report?.schema === 'lawcheck-check/0') done(report.findings);
    else fail(new Error(`lawcheck gave no report:\n${stdout || error}`));
  });
});

async function judge(copy) {
  const dir = mkdtempSync(join(tmpdir(), 'runes-faults-'));
  try {
    plant(dir, copy);
    const findings = await check(dir, [...copy.files.keys()]);
    return [...copy.files].map(([file, one]) => {
      const codes = [...new Set(findings.filter((finding) => finding.file === file).map(({ code, rule }) => rule ?? code))];
      const good = one.caught === undefined ? codes.length === 0 : codes.length === 1 && codes[0] === one.caught;
      return { good, line: `${file}  ${one.code?.replaceAll('\n', ' ') ?? 'a changed text'}\n    wanted ${one.caught ?? 'nothing'}, got ${codes.join(', ') || 'nothing'}` };
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const queue = copiesFor(CASES);
const results = [];
await Promise.all(Array.from({ length: Math.min(4, availableParallelism(), queue.length) }, async () => {
  for (let copy = queue.shift(); copy; copy = queue.shift()) results.push(...await judge(copy));
}));

const wrong = results.filter(({ good }) => !good);
for (const { line } of wrong) console.log(line);
const mistakes = CASES.filter(({ caught }) => caught !== undefined).length;
console.log(wrong.length === 0
  ? `${mistakes} planted faults caught, ${CASES.length - mistakes} correct neighbours passed`
  : `${wrong.length} of ${CASES.length} cases went wrong`);
process.exitCode = wrong.length === 0 ? 0 : 1;

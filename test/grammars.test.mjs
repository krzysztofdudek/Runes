import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync, readdirSync, mkdirSync, cpSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadGrammarManifest, buildGrammars, verifyGrammarFiles, LANGUAGES, EXTENSION_TO_LANGUAGE,
  grammarExtensionForPath, getLanguageForExtension, relationLanguageForPath, primaryExtensionForLanguage, getGrammarForExtension, getLanguageDisplayName,
} from '@chrisdudek/runes/grammars';
import { makeTempRepo } from './helpers/internal/testkit.mjs';
import { functionsOf, lexerFaults } from './helpers/wasm-jumps.mjs';
import {
  validateGrammarManifest, parseGrammarManifest, GRAMMAR_MANIFEST_SCHEMA, shippedGrammarsDir, syntaxNodeTypesFile, sparseParseTable, optimizeLexer,
} from './helpers/internal/grammars.mjs';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const manifestPath = require.resolve('@chrisdudek/runes/grammars/manifest.json');
const pkg = JSON.parse(readFileSync(require.resolve('@chrisdudek/runes/package.json'), 'utf8'));
const hex = (c) => c.repeat(64);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const manifest = loadGrammarManifest();
const byLanguage = new Map(manifest.grammars.map((g) => [g.language, g]));

describe('the shipped manifest', () => {
  test('is valid and reachable through the package exports', () => {
    const m = parseGrammarManifest(readFileSync(manifestPath, 'utf8'));
    assert.equal(m.schema, GRAMMAR_MANIFEST_SCHEMA);
    assert.equal(path.resolve(shippedGrammarsDir(), 'manifest.json'), manifestPath);
  });

  test('the runtime pin equals the web-tree-sitter peer and dev dependency, and the cli pin the tree-sitter-cli dev dependency', () => {
    assert.equal(manifest.runtime.version, '0.27.2');
    assert.equal(manifest.runtime.version, pkg.peerDependencies['web-tree-sitter']);
    assert.equal(manifest.runtime.version, pkg.devDependencies['web-tree-sitter']);
    assert.equal(manifest.cli.version, pkg.devDependencies['tree-sitter-cli']);
  });

  test('the runtime pin carries the sha256 of the installed web-tree-sitter.wasm', () => {
    assert.equal(manifest.runtime.wasmSha256, sha(readFileSync(require.resolve('web-tree-sitter/web-tree-sitter.wasm'))));
  });

  test('pins the union of the two family grammar sets: 16 shared languages, 7 more, the three stylesheet ones, HTML and Swift', () => {
    const shared = ['typescript', 'tsx', 'javascript', 'python', 'go', 'rust', 'java', 'csharp', 'c', 'cpp', 'php', 'ruby', 'json', 'kotlin', 'yaml', 'toml'];
    const more = ['scala', 'bash', 'lua', 'zig', 'groovy', 'solidity', 'properties', 'scss', 'css', 'html', 'swift', 'less'];
    assert.deepEqual(manifest.grammars.map((g) => g.language), [...shared, ...more]);
  });

  test('every language of the table has a pinned grammar for the file it names, and a pin of its own name names the same file', () => {
    const byFile = new Map(manifest.grammars.map((g) => [g.wasmFile, g]));
    for (const def of Object.values(LANGUAGES)) {
      assert.ok(byFile.get(def.wasmFile), `no pin for the grammar file of ${def.id}`);
      if (byLanguage.has(def.id)) assert.equal(byLanguage.get(def.id).wasmFile, def.wasmFile, def.id);
    }
  });

  test('bash is the npm package of WillBooster as it stands, and its note says how to rebuild it', () => {
    const bash = byLanguage.get('bash');
    assert.equal(bash.wasmFile, 'tree-sitter-bash.wasm');
    assert.equal(bash.repo, 'https://github.com/WillBooster/tree-sitter-bash');
    assert.equal(bash.commit, 'd60ac397733811881a47e96fb72485268126ceff');
    assert.equal(bash.version, '2.1.9');
    assert.equal(bash.cli, '0.27.0');
    assert.equal(bash.abi, 15);
    assert.deepEqual(bash.source, { kind: 'npm', package: '@willbooster/tree-sitter-bash', version: '2.1.9', wasmPath: 'tree-sitter-bash.wasm', nodeTypesPath: 'src/node-types.json' });
    assert.deepEqual(bash.sha256, { wasm: 'edf297ee7ed7479ada6946294cf0ed63c60ff808eb3b79372e579d45a50ea0ce', nodeTypes: '2c59170bf7be8e51312e825b7c6a93a7916e659e7989faf6de8106e59662a6d8' });
    assert.match(bash.note, /runtime of their own[\s\S]*last[\s\S]*0\.27\.2[\s\S]*1 105 366[\s\S]*4af34425/);
  });

  test('PHP is the php grammar (PHP with the HTML around it), not php_only', () => {
    const php = byLanguage.get('php');
    assert.equal(php.wasmFile, 'tree-sitter-php.wasm');
    assert.equal(php.source.kind, 'source');
    assert.equal(php.source.dir, 'php');
    assert.equal(LANGUAGES.php.wasmFile, 'tree-sitter-php.wasm');
  });

  test('every patch a pin names exists, and every shipped patch is named by a pin', () => {
    const named = new Set(manifest.grammars.flatMap((g) => (g.source.kind === 'source' ? g.source.patches ?? [] : [])));
    for (const p of named) assert.ok(existsSync(path.join(shippedGrammarsDir(), p)), `missing ${p}`);
    const shipped = readdirSync(path.join(shippedGrammarsDir(), 'patches')).map((f) => `patches/${f}`);
    assert.deepEqual(shipped.sort(), [...named].sort());
    assert.equal(named.size, 14);
  });

  test('every pin has its licence text in grammars/licenses/, and no other file is there', () => {
    const dir = path.join(shippedGrammarsDir(), 'licenses');
    assert.deepEqual(readdirSync(dir).sort(), manifest.grammars.map((g) => `${g.language}.txt`).sort());
    const text = (language) => readFileSync(path.join(dir, `${language}.txt`), 'utf8');
    for (const g of manifest.grammars) {
      assert.match(text(g.language), /Permission is hereby granted, free of charge/, g.language);
    }
    for (const language of ['typescript', 'tsx']) {
      assert.match(text(language), /Copyright \(c\) 2017 Max Brunsfeld/, `${language}: tree-sitter-typescript`);
      assert.ok(text(language).includes(text('javascript')), `${language}: tree-sitter-javascript, whose grammar it is built from`);
    }
    assert.equal(text('css'), text('scss'));
    assert.match(text('groovy'), /hold no licence file[\s\S]*Copyright \(c\) Amaan Qureshi\n/);
    assert.ok(text('groovy').endsWith(text('java')), 'groovy: tree-sitter-java, whose grammar it extends');
    assert.match(text('less'), /Copyright \(c\) 2024 Amaan Qureshi[^\n]*\nCopyright \(c\) 2024 Jim Liang[\s\S]*Copyright \(c\) 2026 braininteractive[\s\S]*Copyright \(c\) 2018 Max Brunsfeld/, 'less: the grammar, the changes of its patch and tree-sitter-css, which it is built on');
    assert.match(text('html'), /Copyright \(c\) 2014 Max Brunsfeld[\s\S]*Copyright © WHATWG[\s\S]*BSD 3-Clause License/, 'html: the table of character references its scanner carries');
  });

  test('every pin names its licence: the SPDX expression of the text in its file', () => {
    const other = { html: 'MIT AND BSD-3-Clause', swift: 'MIT AND Unicode-3.0' };
    for (const g of manifest.grammars) assert.deepEqual(g.license, { spdx: other[g.language] ?? 'MIT', file: `licenses/${g.language}.txt` }, g.language);
    const swift = readFileSync(path.join(shippedGrammarsDir(), 'licenses', 'swift.txt'), 'utf8');
    assert.match(swift, /^MIT License\n\nCopyright \(c\) 2026 konomanoasa\n[\s\S]*\n\nUNICODE LICENSE V3\n[\s\S]*Copyright © 1991-2026 Unicode, Inc\./);
  });

  test('Swift is generated from one commit of its source with one patch, the sparse table and an optimized lexer, and its note says what the patch gives up', () => {
    const swift = byLanguage.get('swift');
    assert.equal(swift.repo, 'https://github.com/konomanoasa/tree-sitter-swift');
    assert.equal(swift.commit, '70ca9d371a42e999799e8284645a886cde4ab0f0');
    assert.equal(swift.cli, '0.27.2');
    assert.equal(swift.abi, 15);
    assert.equal(swift.wasmFile, 'tree-sitter-swift.wasm');
    assert.deepEqual(swift.source, { kind: 'source', dir: '.', generate: true, sparseTable: true, optimizedLexer: true, patches: ['patches/tree-sitter-swift-forms-and-versions.patch'] });
    assert.deepEqual(swift.sha256, { wasm: 'e40b7f79a26412a1abd044874d2160d506752adc3427002d6d0a003f98989a03', nodeTypes: '5632030901b4f79b4767889f8a8eeb0de276d2b75339b3f999b051a50b522191' });
    assert.match(swift.note, /gives up[\s\S]*@available\(iOS, \*\)/);
  });

  test('CSS and SCSS are two files of one commit: SCSS as the repository stands, CSS generated with one patch', () => {
    const scss = byLanguage.get('scss');
    const css = byLanguage.get('css');
    for (const pin of [scss, css]) {
      assert.equal(pin.repo, 'https://github.com/P233/tree-sitter-scss');
      assert.equal(pin.commit, '5b999b4ae9279d668d74eae9780a4c02625b9cdc');
      assert.equal(pin.cli, '0.27.2');
      assert.equal(pin.wasmFile, `tree-sitter-${pin.language}.wasm`);
    }
    assert.deepEqual(scss.source, { kind: 'source', dir: '.', generate: false });
    assert.deepEqual(css.source, { kind: 'source', dir: 'css', generate: true, optimizedLexer: true, patches: ['patches/tree-sitter-scss-css-entry.patch'] });
    assert.equal(css.sha256.nodeTypes, scss.sha256.nodeTypes, 'the two grammars have the same node names');
    assert.equal(typeof css.note, 'string');
  });

  test('Less is generated from one commit of its source on one commit of CSS, with two patches and an optimized lexer', () => {
    const less = byLanguage.get('less');
    assert.equal(less.repo, 'https://github.com/jimliang/tree-sitter-less');
    assert.equal(less.commit, 'e5ae6245f841b5778c79ac93b28fa4f56b679c5d');
    assert.equal(less.cli, '0.27.2');
    assert.equal(less.abi, 15);
    assert.equal(less.wasmFile, 'tree-sitter-less.wasm');
    assert.deepEqual(less.source, {
      kind: 'source', dir: '.', generate: true, optimizedLexer: true,
      patches: ['patches/tree-sitter-less-1.patch', 'patches/tree-sitter-less-2.patch'],
      deps: [{ path: 'node_modules/tree-sitter-css', repo: 'https://github.com/tree-sitter/tree-sitter-css', commit: '98c7b3dceb24f1ee17f1322f3947e55638251c37' }],
    });
    assert.deepEqual(less.sha256, { wasm: '699540e1199d3e854d10fd6d597db9279c05636cacccf22f5097f605680ba125', nodeTypes: '110b755f63d340518a1ec21493873b92bd4f6c1b6a63350d827c24826b3f6791' });
    assert.match(less.note, /braininteractive/);
    assert.deepEqual(less.license, { spdx: 'MIT', file: 'licenses/less.txt' });
  });

  test('HTML is built from one commit of its source with two patches, and its note carries the old-tree warning', () => {
    const html = byLanguage.get('html');
    assert.equal(html.repo, 'https://github.com/WillBooster/tree-sitter-html');
    assert.equal(html.commit, '825bd9b4eaa24429b1d0a178dc83819615b3bc62');
    assert.equal(html.cli, '0.27.2');
    assert.equal(html.abi, 15);
    assert.equal(html.wasmFile, 'tree-sitter-html.wasm');
    assert.deepEqual(html.source, { kind: 'source', dir: '.', generate: true, patches: ['patches/tree-sitter-html-standard-runtime.patch', 'patches/tree-sitter-html-comments.patch'] });
    assert.deepEqual(html.sha256, { wasm: '4ff4cf8317a9086494e9f0a1acdab89d2bbd006653522ee6044de62102f20c88', nodeTypes: '4ca298450d5e98a3cfb13c1025498de749ef9e6fb09356e0a20a9dac7d27e469' });
    assert.doesNotMatch(html.note, /Licen[cs]e/);
    assert.match(html.note, /old tree/);
  });

  test('the npm grammar packages Runes installs are the pinned versions', () => {
    for (const g of manifest.grammars) {
      if (g.source.kind !== 'npm' || pkg.devDependencies[g.source.package] === undefined) continue;
      assert.equal(pkg.devDependencies[g.source.package], g.source.version, g.source.package);
    }
  });
});

describe('validateGrammarManifest', () => {
  const base = { schema: 'runes-grammars/1', runtime: { package: 'web-tree-sitter', version: '0.27.0', wasmSha256: hex('9') }, cli: { package: 'tree-sitter-cli', version: '0.27.0' } };

  test('a manifest with each source kind validates', () => {
    const m = {
      ...base,
      grammars: [
        { language: 'javascript', wasmFile: 'tree-sitter-javascript.wasm', source: { kind: 'npm', package: 'tree-sitter-javascript', version: '0.25.0', wasmPath: 'tree-sitter-javascript.wasm', nodeTypesPath: 'src/node-types.json' }, sha256: { wasm: hex('a'), nodeTypes: hex('b') } },
        { language: 'go', wasmFile: 'tree-sitter-go.wasm', repo: 'https://github.com/tree-sitter/tree-sitter-go', commit: '1'.repeat(40), source: { kind: 'github-release', url: 'https://github.com/tree-sitter/tree-sitter-go/releases/download/v1/tree-sitter-go.wasm' }, sha256: { wasm: hex('c'), nodeTypes: hex('d') } },
        { language: 'typescript', wasmFile: 'tree-sitter-typescript.wasm', repo: 'https://github.com/tree-sitter/tree-sitter-typescript', commit: '0'.repeat(40), cli: '0.27.0', abi: 15, source: { kind: 'source', dir: 'typescript', generate: true, patches: ['patches/x.patch'], deps: [{ path: 'node_modules/tree-sitter-javascript', repo: 'https://github.com/tree-sitter/tree-sitter-javascript', commit: '2'.repeat(40) }] }, sha256: { wasm: hex('e'), nodeTypes: hex('f') } },
      ],
    };
    assert.deepEqual(validateGrammarManifest(m), []);
  });

  test('invalid manifests list every problem', () => {
    const bad = {
      schema: 'runes-grammars/2',
      runtime: { package: 'web-tree-sitter', version: '^0.27.0' },
      grammars: [
        { language: 'go', wasmFile: 'go.wasm', source: { kind: 'npm', package: 'x', version: '1.0', wasmPath: '../x.wasm', nodeTypesPath: 'n.json' }, sha256: { wasm: 'nope', nodeTypes: hex('a') }, extra: 1 },
        { language: 'go', wasmFile: 'go.wasm', commit: 'abc', source: { kind: 'source', dir: '.', generate: 'yes', patches: ['../evil.patch'] }, sha256: { wasm: hex('a'), nodeTypes: hex('b') } },
        { language: 'x', wasmFile: 'x.wasm', source: { kind: 'github-release', url: 'http://insecure' }, sha256: { wasm: hex('a'), nodeTypes: hex('b') } },
        { language: 'y', wasmFile: 'y.wasm', source: { kind: 'ftp' }, sha256: { wasm: hex('a'), nodeTypes: hex('b') } },
      ],
    };
    const errors = validateGrammarManifest(bad);
    for (const expected of [
      'manifest.schema', 'manifest.runtime.version', 'manifest.runtime.wasmSha256', 'manifest.cli: missing', "manifest.grammars[0]: unknown key 'extra'", 'manifest.grammars[0].source.version', 'manifest.grammars[0].source.wasmPath', 'manifest.grammars[0].sha256.wasm',
      "manifest.grammars[1].language: duplicate 'go'", "manifest.grammars[1].wasmFile: duplicate 'go.wasm'", 'manifest.grammars[1].commit', 'manifest.grammars[1].source.generate', 'manifest.grammars[1].source.patches[0]', 'manifest.grammars[1].repo: required',
      'manifest.grammars[2].source.url', 'manifest.grammars[2].repo: required', 'manifest.grammars[2].commit: required', 'manifest.grammars[3].source.kind',
    ]) assert.ok(errors.some((e) => e.startsWith(expected)), `expected an error starting '${expected}' in:\n${errors.join('\n')}`);
    assert.throws(() => parseGrammarManifest(JSON.stringify(bad)), /invalid grammar manifest/);
  });

  test('a source build must name the manifest cli version', () => {
    const m = { ...base, grammars: [{ language: 'java', wasmFile: 'j.wasm', repo: 'https://x/y', commit: '0'.repeat(40), cli: '0.26.0', source: { kind: 'source', dir: '.', generate: false }, sha256: { wasm: hex('a'), nodeTypes: hex('b') } }] };
    assert.deepEqual(validateGrammarManifest(m), ["manifest.grammars[0].cli: a source build must name the manifest's cli.version (0.27.0)"]);
  });

  const pinned = (source, extra = {}) => ({ ...base, grammars: [{ language: 'toy', wasmFile: 't.wasm', repo: 'https://x/y', commit: '0'.repeat(40), cli: '0.27.0', source: { kind: 'source', dir: '.', generate: true, ...source }, sha256: { wasm: hex('a'), nodeTypes: hex('b') }, ...extra }] });

  test('a source may ask for the sparse table of a generated parser, and a pin may name its licence', () => {
    assert.deepEqual(validateGrammarManifest(pinned({ sparseTable: true }, { license: { spdx: 'MIT AND Unicode-3.0', file: 'licenses/toy.txt' } })), []);
    assert.deepEqual(validateGrammarManifest(pinned({ generate: false, sparseTable: false })), []);
  });

  test('a source may ask for an optimized lexer, generated or not, and the field is a boolean', () => {
    for (const generate of [true, false]) assert.deepEqual(validateGrammarManifest(pinned({ generate, optimizedLexer: true })), []);
    assert.deepEqual(validateGrammarManifest(pinned({ optimizedLexer: 'yes' })), ['manifest.grammars[0].source.optimizedLexer: expected a boolean']);
  });

  test('sparseTable without generate, and a licence that is not an SPDX expression with a file under licenses/, are refused', () => {
    const errorsOf = (source, extra) => validateGrammarManifest(pinned(source, extra));
    assert.deepEqual(errorsOf({ sparseTable: 'yes' }), ['manifest.grammars[0].source.sparseTable: expected a boolean']);
    assert.deepEqual(errorsOf({ generate: false, sparseTable: true }), ['manifest.grammars[0].source.sparseTable: needs generate, which writes the parser.c it changes']);
    assert.deepEqual(errorsOf({}, { license: 'MIT' }), ['manifest.grammars[0].license: expected spdx and file']);
    assert.deepEqual(errorsOf({}, { license: { spdx: '', file: 'patches/toy.txt', url: 'x' } }), ["manifest.grammars[0].license: unknown key 'url'", 'manifest.grammars[0].license.spdx: missing', 'manifest.grammars[0].license.file: expected a path under licenses/']);
    for (const file of ['licenses/../toy.txt', '/licenses/toy.txt', 'licenses/']) assert.deepEqual(errorsOf({}, { license: { spdx: 'MIT', file } }), ['manifest.grammars[0].license.file: expected a path under licenses/'], file);
  });

  test('syntaxNodeTypesFile names the node-types.json beside a grammar', () => {
    assert.equal(syntaxNodeTypesFile('tree-sitter-c_sharp.wasm'), 'tree-sitter-c_sharp.node-types.json');
  });
});

// The lines tree-sitter's generator writes above a lexer of more than 300 states: 0.27.2 with "jump-tables", the older ones that wrote the parser.c of some pins without.
const optimizerOff = (gcc) => `#ifdef _MSC_VER
#pragma optimize("", off)
#elif defined(__clang__)
#pragma clang optimize off
#elif defined(__GNUC__)
#pragma GCC optimize (${gcc})
#endif

`;

describe('optimizedLexer', () => {
  const parser = (pragma) => `#include "tree_sitter/parser.h"\n\n${pragma}#define STATE_COUNT 6\n`;

  test('takes the lines that turn the compiler\'s optimizer off out of parser.c, in each form the generator has written', () => {
    for (const gcc of ['"O0"', '"O0", "jump-tables"']) assert.equal(optimizeLexer(parser(optimizerOff(gcc)), 'toy'), parser(''), gcc);
  });

  test('refuses a parser.c without those lines, and one that turns the optimizer off in another way', () => {
    assert.throws(() => optimizeLexer(parser(''), 'toy'), /^Error: grammar toy: optimizedLexer /);
    assert.throws(() => optimizeLexer(parser('#pragma clang optimize off\n'), 'toy'), /^Error: grammar toy: optimizedLexer /);
    assert.throws(() => optimizeLexer(parser(optimizerOff('"O0"')) + '#pragma clang optimize off\n', 'toy'), /^Error: grammar toy: optimizedLexer /);
  });

  test('gives the same parser.c before and after sparseTable', () => {
    const generated = optimizerOff('"O0", "jump-tables"') + DENSE_PARSER;
    assert.equal(optimizeLexer(sparseParseTable(generated, 'toy'), 'toy'), SPARSE_PARSER);
    assert.equal(sparseParseTable(optimizeLexer(generated, 'toy'), 'toy'), SPARSE_PARSER);
  });
});

describe('what V8 needs to optimize a grammar', () => {
  test('the reader counts each br, br_if, entry of a br_table and return by the place it leads to, and the instructions that touch memory', () => {
    const wasm = (...code) => Uint8Array.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 3, 2, 1, 0, 10, code.length + 4, 1, code.length + 2, 0, ...code, 0x0b]);
    const read = (...code) => {
      const bytes = wasm(...code);
      assert.ok(WebAssembly.validate(bytes), 'the example is a valid module');
      return functionsOf(bytes)[0].jumps;
    };
    const zero = [0x41, 0];
    assert.equal(read(), 0);
    assert.equal(read(0x02, 0x40, ...zero, 0x0d, 0, ...zero, 0x0d, 0, 0x0c, 0, 0x0b), 3);
    assert.equal(read(0x02, 0x40, 0x02, 0x40, ...zero, 0x0e, 3, 1, 0, 1, 1, 0x0b, ...zero, 0x0d, 0, 0x0b), 4);
    assert.equal(read(0x02, 0x40, ...zero, 0x0d, 1, ...zero, 0x0d, 0, 0x0f, 0x0b), 2);
    assert.deepEqual(functionsOf(wasm(...zero, 0x28, 2, 0, 0x1a)), [{ size: 8, jumps: 0, memoryShare: 1 / 4 }]);
    assert.throws(() => functionsOf(wasm(0xfd, 0)), /0xfd is not one this reader knows/);
  });

  // One function: `jumps` branches out of one block, each after `loads` reads of memory.
  const lexer = (jumps, loads) => {
    const number = (n) => (n < 128 ? [n] : [(n & 127) | 128, ...number(n >>> 7)]);
    const code = [0, 0x02, 0x40, ...Array.from({ length: jumps }, () => [...Array.from({ length: loads }, () => [0x41, 0, 0x28, 2, 0, 0x1a]).flat(), 0x41, 0, 0x0d, 0]).flat(), 0x0b, 0x0b];
    const body = [1, ...number(code.length), ...code];
    return Uint8Array.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 10, ...number(body.length), ...body]);
  };

  test('a lexer with too many jumps to one place and one built without the optimizer are faults, and a file its author built so is let through by name', () => {
    assert.deepEqual(lexerFaults('toy', lexer(1100, 0)), []);
    assert.match(lexerFaults('toy', lexer(1101, 0)).join(), /^1101 jumps lead to one place of a function, more than 1100: /);
    assert.match(lexerFaults('toy', lexer(200, 1)).join(), /^a lexer of \d+ bytes was built with the compiler's optimizer off: /);
    assert.deepEqual(lexerFaults('toy', lexer(99, 1)), []);
    assert.deepEqual(lexerFaults('bash', lexer(1200, 1)), []);
    assert.match(lexerFaults('bash', lexer(1201, 1)).join(), /^1201 jumps /);
    assert.match(lexerFaults('bash', lexer(200, 0)).join(), /^its lexers are optimized now: /);
  });

  for (const { language, wasmFile } of manifest.grammars.filter((g) => existsSync(path.join(root, '.grammars', g.wasmFile)))) {
    test(`${language}: V8 can optimize the lexers in little memory`, () => {
      assert.deepEqual(lexerFaults(language, readFileSync(path.join(root, '.grammars', wasmFile))), [], `${wasmFile} (docs/api.md, "A lexer V8 can optimize")`);
    });
  }
});

const DENSE_PARSER = `#define STATE_COUNT 6
#define LARGE_STATE_COUNT 4

static const uint16_t ts_parse_table[LARGE_STATE_COUNT][SYMBOL_COUNT] = {
  [STATE(0)] = {
    [ts_builtin_sym_end] = ACTIONS(1),
  },
  [STATE(1)] = {
    [sym_source] = STATE(5),
    [anon_sym_a] = ACTIONS(3),
  },
  [STATE(2)] = {
    [anon_sym_a] = ACTIONS(5),
    [anon_sym_b] = ACTIONS(7),
    [sym_item] = STATE(3),
    [ts_builtin_sym_end] = ACTIONS(7),
  },
  [STATE(3)] = {
    [anon_sym_a] = ACTIONS(9),
  },
};

static const uint16_t ts_small_parse_table[] = {
  [0] = 1,
    ACTIONS(11), 1,
      anon_sym_b,
  [4] = 1,
    ACTIONS(13), 1,
      anon_sym_a,
};

static const uint32_t ts_small_parse_table_map[] = {
  [SMALL_STATE(4)] = 0,
  [SMALL_STATE(5)] = 4,
};

static const TSParseActionEntry ts_parse_actions[] = {
  [0] = {.entry = {.count = 0, .reusable = false}},
};
`;

const SPARSE_PARSER = `#define STATE_COUNT 6
#define LARGE_STATE_COUNT 2

static const uint16_t ts_parse_table[LARGE_STATE_COUNT][SYMBOL_COUNT] = {
  [STATE(0)] = {
    [ts_builtin_sym_end] = ACTIONS(1),
  },
  [STATE(1)] = {
    [sym_source] = STATE(5),
    [anon_sym_a] = ACTIONS(3),
  },
};

static const uint16_t ts_small_parse_table[] = {
  [0] = 3,
    ACTIONS(7), 2, anon_sym_b, ts_builtin_sym_end,
    ACTIONS(5), 1, anon_sym_a,
    STATE(3), 1, sym_item,
  [11] = 1,
    ACTIONS(9), 1, anon_sym_a,
  [15] = 1,
    ACTIONS(11), 1,
      anon_sym_b,
  [19] = 1,
    ACTIONS(13), 1,
      anon_sym_a,
};

static const uint32_t ts_small_parse_table_map[] = {
  [SMALL_STATE(2)] = 0,
  [SMALL_STATE(3)] = 11,
  [SMALL_STATE(4)] = 15,
  [SMALL_STATE(5)] = 19,
};

static const TSParseActionEntry ts_parse_actions[] = {
  [0] = {.entry = {.count = 0, .reusable = false}},
};
`;

describe('the sparse parse table', () => {
  test('every dense row but the first two moves into the sparse table with its entries, and the rows already there move behind them', () => {
    assert.equal(sparseParseTable(DENSE_PARSER, 'toy'), SPARSE_PARSER);
  });

  test('a parser.c of another shape is refused with the name of the pin', () => {
    const refused = (from, to, why) => {
      const changed = DENSE_PARSER.replace(from, to);
      assert.notEqual(changed, DENSE_PARSER, String(from));
      assert.throws(() => sparseParseTable(changed, 'toy'), (err) => err.message.startsWith('grammar toy: ') && why.test(err.message), why.source);
    };
    refused('  [STATE(3)] = {\n    [anon_sym_a] = ACTIONS(9),\n  },\n', '', /3 rows .* LARGE_STATE_COUNT is 4/);
    refused('[STATE(2)]', '[STATE(7)]', /row 2 of the parse table is of state 7/);
    refused('#define LARGE_STATE_COUNT 4\n', '', /no LARGE_STATE_COUNT/);
    refused('static const uint16_t ts_parse_table[', 'static const uint16_t other[', /no ts_parse_table/);
    refused('static const uint16_t ts_small_parse_table[]', 'static const uint16_t other[]', /no ts_small_parse_table/);
    refused('static const uint32_t ts_small_parse_table_map[]', 'static const uint32_t other[]', /no ts_small_parse_table_map/);
    refused('[sym_item] = STATE(3),', '[sym_item] = SHIFT(3),', /row 2 .* an entry that is neither ACTIONS nor STATE/);
    refused('#define STATE_COUNT 6\n', '', /no STATE_COUNT/);
    refused('  [4] = 1,', '  [0x4] = 1,', /1 rows in the small parse table, 2 in its map, and 2 states/);
    refused('  [SMALL_STATE(5)] = 4,\n', '', /2 rows in the small parse table, 1 in its map, and 2 states/);
    refused('[SMALL_STATE(5)] = 4,', '[SMALL_STATE(5)] = 4u,', /2 rows in the small parse table, 1 in its map, and 2 states/);
    refused('[SMALL_STATE(5)] = 4,', '[SMALL_STATE(5)] = 0,', /state 5 .* small parse table/);
    refused('[SMALL_STATE(4)] = 0,', '[SMALL_STATE(5)] = 0,', /state 4 .* small parse table/);
  });
});

describe('buildGrammars and verifyGrammarFiles', () => {
  const tmp = () => mkdtempSync(path.join(tmpdir(), 'runes-grammars-'));
  // The tests of the sources below the shipped files point the shipped tier at a folder that does not exist, so a checkout that has built the package's files (npm run grammars:package) answers them as one that has not.

  test('an npm pin is copied from the installed package and verified; a second run leaves the files alone', async () => {
    const out = tmp();
    try {
      const first = await buildGrammars({ outDir: out, only: ['javascript', 'go'], resolveFrom: root, offline: true, cacheDir: path.join(out, 'cache'), shippedDir: path.join(out, 'none-shipped') });
      assert.deepEqual(first.map((b) => [b.language, b.from]), [['javascript', 'npm'], ['go', 'npm']]);
      assert.equal(sha(readFileSync(path.join(out, 'tree-sitter-go.wasm'))), byLanguage.get('go').sha256.wasm);
      assert.equal(sha(readFileSync(path.join(out, 'tree-sitter-go.node-types.json'))), byLanguage.get('go').sha256.nodeTypes);
      const second = await buildGrammars({ outDir: out, only: ['go'], resolveFrom: root, offline: true, cacheDir: path.join(out, 'cache') });
      assert.deepEqual(second.map((b) => b.from), ['out']);
      assert.deepEqual(verifyGrammarFiles(out, { only: ['javascript', 'go'] }), []);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('the shipped files come first for every kind of pin, offline, with an empty cache and nothing installed; a damaged one is passed over, and rebuild passes them over', async () => {
    const out = tmp();
    const shipped = path.join(out, 'shipped');
    const empty = path.join(out, 'empty');
    const only = ['typescript', 'go', 'rust'];
    try {
      mkdirSync(shipped);
      mkdirSync(empty);
      for (const language of only) {
        const pin = byLanguage.get(language);
        for (const file of [pin.wasmFile, syntaxNodeTypesFile(pin.wasmFile)]) cpSync(path.join(root, '.grammars', file), path.join(shipped, file));
      }
      assert.deepEqual(only.map((l) => byLanguage.get(l).source.kind), ['source', 'npm', 'github-release']);
      const built = await buildGrammars({ outDir: path.join(out, 'g'), only, shippedDir: shipped, cacheDir: empty, resolveFrom: empty, offline: true });
      assert.deepEqual(built.map((b) => [b.language, b.from]), only.map((l) => [l, 'shipped']));
      assert.deepEqual(verifyGrammarFiles(path.join(out, 'g'), { only }), []);
      assert.deepEqual(readdirSync(empty), [], 'nothing was cached');
      const audit = await buildGrammars({ outDir: path.join(out, 'h'), only: ['go'], shippedDir: shipped, cacheDir: empty, resolveFrom: root, rebuild: true });
      assert.deepEqual(audit.map((b) => b.from), ['npm']);
      const damagedGo = path.join(shipped, 'tree-sitter-go.node-types.json');
      writeFileSync(damagedGo, 'damaged');
      const logs = [];
      const passedOver = await buildGrammars({ outDir: path.join(out, 'i'), only: ['go'], shippedDir: shipped, cacheDir: empty, resolveFrom: root, offline: true, log: (l) => logs.push(l) });
      assert.deepEqual(passedOver.map((b) => b.from), ['npm']);
      assert.ok(logs.some((l) => l.startsWith(`passed over a shipped grammar file that does not match its pin: ${damagedGo} (expected sha256 ${byLanguage.get('go').sha256.nodeTypes}, got ${sha('damaged')})`)), logs.join('\n'));
      const named = (file) => new RegExp(`The package ships this grammar, but ${file.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')} does not match its pin and was passed over: reinstall the package\\.$`);
      await assert.rejects(buildGrammars({ outDir: path.join(out, 'j'), only: ['go'], shippedDir: shipped, cacheDir: empty, resolveFrom: empty, offline: true }), (err) => /tree-sitter-go@0\.25\.0 is not installed/.test(err.message) && named(damagedGo).test(err.message));
      assert.ok(!existsSync(path.join(out, 'j')), 'nothing written');
      const damagedTs = path.join(shipped, 'tree-sitter-typescript.wasm');
      writeFileSync(damagedTs, 'damaged');
      await assert.rejects(buildGrammars({ outDir: path.join(out, 'k'), only: ['typescript'], shippedDir: shipped, cacheDir: empty, resolveFrom: empty, offline: true }), (err) => /typescript is not in the cache .* offline mode forbids/.test(err.message) && named(damagedTs).test(err.message));
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('a cached pin is taken from the content-addressed cache; a damaged entry is evicted and offline mode then refuses', async () => {
    const out = tmp();
    const cache = path.join(out, 'cache');
    const pin = byLanguage.get('rust');
    try {
      mkdirSync(cache);
      const src = path.join(root, '.grammars');
      writeFileSync(path.join(cache, pin.sha256.wasm), readFileSync(path.join(src, pin.wasmFile)));
      writeFileSync(path.join(cache, pin.sha256.nodeTypes), readFileSync(path.join(src, syntaxNodeTypesFile(pin.wasmFile))));
      const built = await buildGrammars({ outDir: path.join(out, 'g'), only: ['rust'], resolveFrom: root, offline: true, cacheDir: cache, shippedDir: path.join(out, 'none-shipped') });
      assert.deepEqual(built.map((b) => b.from), ['cache']);
      writeFileSync(path.join(cache, pin.sha256.wasm), 'damaged');
      const logs = [];
      await assert.rejects(buildGrammars({ outDir: path.join(out, 'h'), only: ['rust'], resolveFrom: root, offline: true, cacheDir: cache, shippedDir: path.join(out, 'none-shipped'), log: (l) => logs.push(l) }), /not in the cache .* offline/);
      assert.ok(logs.some((l) => l.includes('evicted a damaged cache entry')));
      assert.ok(!existsSync(path.join(cache, pin.sha256.wasm)));
      assert.ok(!existsSync(path.join(out, 'h', pin.wasmFile)), 'nothing written for a failed pin');
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('on Windows a source pin comes from the cache; a cold cache is refused with the reason, before any download or build', async () => {
    const out = tmp();
    const cache = path.join(out, 'cache');
    const pin = byLanguage.get('typescript');
    try {
      assert.equal(pin.source.kind, 'source');
      mkdirSync(cache);
      await assert.rejects(buildGrammars({ outDir: path.join(out, 'g'), only: ['typescript'], resolveFrom: root, cacheDir: cache, shippedDir: path.join(out, 'none-shipped'), platform: 'win32' }), /typescript is not in the cache .* does not work on Windows: .* Linux, macOS or WSL/);
      assert.ok(!existsSync(path.join(out, 'g')), 'nothing written');
      const src = path.join(root, '.grammars');
      writeFileSync(path.join(cache, pin.sha256.wasm), readFileSync(path.join(src, pin.wasmFile)));
      writeFileSync(path.join(cache, pin.sha256.nodeTypes), readFileSync(path.join(src, syntaxNodeTypesFile(pin.wasmFile))));
      const built = await buildGrammars({ outDir: path.join(out, 'g'), only: ['typescript'], resolveFrom: root, cacheDir: cache, shippedDir: path.join(out, 'none-shipped'), platform: 'win32' });
      assert.deepEqual(built.map((b) => b.from), ['cache']);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('a pin whose bytes differ fails before anything is written, and verifyGrammarFiles names the mismatch', async () => {
    const out = tmp();
    try {
      const m = structuredClone(manifest);
      const go = m.grammars.find((g) => g.language === 'go');
      go.sha256.wasm = hex('0');
      await assert.rejects(buildGrammars({ outDir: out, manifest: m, only: ['javascript', 'go'], resolveFrom: root, offline: true, shippedDir: path.join(out, 'none-shipped') }), /grammar pin mismatch for go \(wasm\)/);
      assert.deepEqual(readdirSync(out), [], 'a failing pin leaves no partial set behind');
      cpSync(path.join(root, '.grammars', 'tree-sitter-go.wasm'), path.join(out, 'tree-sitter-go.wasm'));
      const problems = verifyGrammarFiles(out, { only: ['go'], manifest: m });
      assert.deepEqual(problems.map((p) => [p.file, p.problem]), [['tree-sitter-go.wasm', 'mismatch'], ['tree-sitter-go.node-types.json', 'missing']]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('an npm package at another version than its pin is refused', async () => {
    const out = tmp();
    try {
      const m = structuredClone(manifest);
      m.grammars.find((g) => g.language === 'python').source.version = '0.24.0';
      await assert.rejects(buildGrammars({ outDir: out, manifest: m, only: ['python'], resolveFrom: root, offline: true, shippedDir: path.join(out, 'none-shipped') }), /tree-sitter-python@0\.25\.0 is installed, but its pin is 0\.24\.0/);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  // A source pin built end to end, with the real git steps and a stand-in for tree-sitter-cli: the grammar repository is checked out at the pinned commit, patched, its dependency checked out beside it, generated and built, and the bytes verified and cached.
  test('a source pin is checked out, patched, given its deps, generated, built, verified and cached', { skip: process.platform === 'win32' && 'the stand-in CLI is a shell script, and Windows refuses source builds anyway' }, async () => {
    const out = tmp();
    const grammar = makeTempRepo({ files: { 'g/grammar.txt': 'rules v1\n' } });
    const dep = makeTempRepo({ files: { 'dep.txt': 'dep bytes\n' } });
    try {
      const patches = path.join(out, 'patches');
      mkdirSync(patches);
      grammar.write('g/grammar.txt', 'rules v2\n');
      writeFileSync(path.join(patches, 'fix.patch'), grammar.git('diff'));
      grammar.git('checkout', '--', '.');
      const commit = grammar.git('rev-parse', 'HEAD').trim();
      const depCommit = dep.git('rev-parse', 'HEAD').trim();
      // The stand-in: --version answers the pinned version; generate writes node-types.json; build concatenates the grammar and its dependency.
      const cliDir = path.join(out, 'proj', 'node_modules', 'tree-sitter-cli');
      mkdirSync(cliDir, { recursive: true });
      writeFileSync(path.join(cliDir, 'package.json'), JSON.stringify({ name: 'tree-sitter-cli', version: manifest.cli.version }));
      writeFileSync(path.join(cliDir, 'tree-sitter'), `#!/bin/sh\ncase "$1" in\n  --version) echo "tree-sitter ${manifest.cli.version} (stand-in)";;\n  generate) mkdir -p src && echo '{"generated":true}' > src/node-types.json;;\n  build) cat "$5/grammar.txt" "$5/../deps/x/dep.txt" > "$4";;\nesac\n`, { mode: 0o755 });
      const wasm = Buffer.from('rules v2\ndep bytes\n');
      const nodeTypes = Buffer.from('{"generated":true}\n');
      const m = { ...structuredClone(manifest), grammars: [{
        language: 'toy', wasmFile: 'tree-sitter-toy.wasm', repo: grammar.dir, commit, version: '1', cli: manifest.cli.version, abi: 15,
        source: { kind: 'source', dir: 'g', generate: true, patches: ['patches/fix.patch'], deps: [{ path: 'deps/x', repo: dep.dir, commit: depCommit }] },
        sha256: { wasm: sha(wasm), nodeTypes: sha(nodeTypes) },
      }] };
      const cache = path.join(out, 'cache');
      const logs = [];
      const built = await buildGrammars({ outDir: path.join(out, 'g1'), manifest: m, patchesRoot: out, resolveFrom: path.join(out, 'proj'), cacheDir: cache, log: (l) => logs.push(l) });
      assert.deepEqual(built.map((b) => [b.language, b.from]), [['toy', 'source']]);
      assert.deepEqual(readFileSync(path.join(out, 'g1', 'tree-sitter-toy.wasm')), wasm);
      assert.deepEqual(readFileSync(path.join(out, 'g1', 'tree-sitter-toy.node-types.json')), nodeTypes);
      assert.ok(logs.some((l) => l.includes(`building toy from ${grammar.dir} at ${commit}`)));
      assert.ok(existsSync(path.join(cache, sha(wasm))), 'the cache holds the build under its sha256');
      const again = await buildGrammars({ outDir: path.join(out, 'g2'), manifest: m, patchesRoot: out, resolveFrom: path.join(out, 'proj'), cacheDir: cache, offline: true });
      assert.deepEqual(again.map((b) => b.from), ['cache']);
      // rebuild ignores the cache and derives the bytes again.
      const audit = await buildGrammars({ outDir: path.join(out, 'g3'), manifest: m, patchesRoot: out, resolveFrom: path.join(out, 'proj'), cacheDir: cache, rebuild: true });
      assert.deepEqual(audit.map((b) => b.from), ['source']);
      // The stand-in at another version is refused before any build; no tree-sitter-cli at all is refused with what to install.
      writeFileSync(path.join(cliDir, 'tree-sitter'), '#!/bin/sh\necho "tree-sitter 0.1.0"\n', { mode: 0o755 });
      await assert.rejects(buildGrammars({ outDir: path.join(out, 'g4'), manifest: m, patchesRoot: out, resolveFrom: path.join(out, 'proj'), cacheDir: path.join(out, 'cold') }), /pins tree-sitter-cli 0\.27\.2, but 0\.1\.0 is installed/);
      mkdirSync(path.join(out, 'bare'));
      await assert.rejects(buildGrammars({ outDir: path.join(out, 'g5'), manifest: m, patchesRoot: out, resolveFrom: path.join(out, 'bare'), cacheDir: path.join(out, 'cold') }), /needs tree-sitter-cli 0\.27\.2 installed/);
    } finally {
      grammar.cleanup(); dep.cleanup();
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('sparseTable rewrites the generated parser.c before the build', { skip: process.platform === 'win32' && 'the stand-in CLI is a shell script, and Windows refuses source builds anyway' }, async () => {
    const out = tmp();
    const grammar = makeTempRepo({ files: { 'dense.c': DENSE_PARSER } });
    try {
      const cliDir = path.join(out, 'proj', 'node_modules', 'tree-sitter-cli');
      mkdirSync(cliDir, { recursive: true });
      writeFileSync(path.join(cliDir, 'package.json'), JSON.stringify({ name: 'tree-sitter-cli', version: manifest.cli.version }));
      writeFileSync(path.join(cliDir, 'tree-sitter'), `#!/bin/sh\ncase "$1" in\n  --version) echo "tree-sitter ${manifest.cli.version}";;\n  generate) mkdir -p src && cp dense.c src/parser.c && echo '[]' > src/node-types.json;;\n  build) cat "$5/src/parser.c" > "$4";;\nesac\n`, { mode: 0o755 });
      const m = { ...structuredClone(manifest), grammars: [{
        language: 'toy', wasmFile: 'tree-sitter-toy.wasm', repo: grammar.dir, commit: grammar.git('rev-parse', 'HEAD').trim(), cli: manifest.cli.version,
        source: { kind: 'source', dir: '.', generate: true, sparseTable: true },
        sha256: { wasm: sha(SPARSE_PARSER), nodeTypes: sha('[]\n') },
      }] };
      await buildGrammars({ outDir: path.join(out, 'g'), manifest: m, resolveFrom: path.join(out, 'proj'), cacheDir: path.join(out, 'cache'), shippedDir: path.join(out, 'none-shipped') });
      assert.equal(readFileSync(path.join(out, 'g', 'tree-sitter-toy.wasm'), 'utf8'), SPARSE_PARSER);
    } finally {
      grammar.cleanup();
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('optimizedLexer rewrites parser.c before the build, one that was not generated too', { skip: process.platform === 'win32' && 'the stand-in CLI is a shell script, and Windows refuses source builds anyway' }, async () => {
    const out = tmp();
    const parserC = '#define STATE_COUNT 6\n';
    const grammar = makeTempRepo({ files: { 'src/parser.c': optimizerOff('"O0"') + parserC, 'src/node-types.json': '[]\n' } });
    try {
      const cliDir = path.join(out, 'proj', 'node_modules', 'tree-sitter-cli');
      mkdirSync(cliDir, { recursive: true });
      writeFileSync(path.join(cliDir, 'package.json'), JSON.stringify({ name: 'tree-sitter-cli', version: manifest.cli.version }));
      writeFileSync(path.join(cliDir, 'tree-sitter'), `#!/bin/sh\ncase "$1" in\n  --version) echo "tree-sitter ${manifest.cli.version}";;\n  build) cat "$5/src/parser.c" > "$4";;\nesac\n`, { mode: 0o755 });
      const m = { ...structuredClone(manifest), grammars: [{
        language: 'toy', wasmFile: 'tree-sitter-toy.wasm', repo: grammar.dir, commit: grammar.git('rev-parse', 'HEAD').trim(), cli: manifest.cli.version,
        source: { kind: 'source', dir: '.', generate: false, optimizedLexer: true },
        sha256: { wasm: sha(parserC), nodeTypes: sha('[]\n') },
      }] };
      await buildGrammars({ outDir: path.join(out, 'g'), manifest: m, resolveFrom: path.join(out, 'proj'), cacheDir: path.join(out, 'cache'), shippedDir: path.join(out, 'none-shipped') });
      assert.equal(readFileSync(path.join(out, 'g', 'tree-sitter-toy.wasm'), 'utf8'), parserC);
    } finally {
      grammar.cleanup();
      rmSync(out, { recursive: true, force: true });
    }
  });

  // A github-release pin downloads its WASM from the release and its node-types.json from the pinned commit; the fetch is stubbed, so the test needs no network.
  test('a github-release pin is downloaded with retries on a server error, never on a client error, and verified', async () => {
    const out = tmp();
    const real = globalThis.fetch;
    const wasm = Buffer.from('released wasm');
    const nodeTypes = Buffer.from('[]');
    const asked = [];
    const answers = [];
    globalThis.fetch = async (url) => {
      asked.push(String(url));
      const a = answers.shift() ?? 'ok';
      if (a === 'throw') throw new Error('socket hang up');
      if (typeof a === 'number') return new Response('no', { status: a });
      return new Response(String(url).endsWith('node-types.json') ? nodeTypes : wasm, { status: 200 });
    };
    try {
      const m = { ...structuredClone(manifest), grammars: [{
        language: 'toy', wasmFile: 'tree-sitter-toy.wasm', repo: 'https://github.com/example/tree-sitter-toy', commit: 'a'.repeat(40), version: '1', cli: 'x', abi: 15,
        source: { kind: 'github-release', url: 'https://github.com/example/tree-sitter-toy/releases/download/v1/tree-sitter-toy.wasm' },
        sha256: { wasm: sha(wasm), nodeTypes: sha(nodeTypes) },
      }] };
      answers.push(503, 'throw');
      const built = await buildGrammars({ outDir: path.join(out, 'g'), manifest: m, cacheDir: path.join(out, 'cache') });
      assert.deepEqual(built.map((b) => b.from), ['download']);
      assert.deepEqual(asked, [m.grammars[0].source.url, m.grammars[0].source.url, m.grammars[0].source.url, `https://raw.githubusercontent.com/example/tree-sitter-toy/${'a'.repeat(40)}/src/node-types.json`], 'a 503 and a network error are retried');
      asked.length = 0;
      answers.push(404);
      await assert.rejects(buildGrammars({ outDir: path.join(out, 'h'), manifest: m, cacheDir: path.join(out, 'cold') }), /grammar download failed: .*tree-sitter-toy\.wasm -> HTTP 404/);
      assert.equal(asked.length, 1, 'a 404 is not retried');
    } finally {
      globalThis.fetch = real;
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('--only with a language the manifest does not pin is an error', async () => {
    await assert.rejects(buildGrammars({ outDir: tmp(), only: ['cobol'], resolveFrom: root, offline: true }), /pins no grammar for: cobol/);
  });

  test('verifyGrammarFiles refuses an id the manifest does not pin, so a misspelt one never reads as a directory without a fault', () => {
    for (const only of [['bahs'], ['bash', 'bahs'], ['toString']]) assert.throws(() => verifyGrammarFiles(path.join(root, '.grammars'), { only }), new RegExp(`pins no grammar for: ${only.at(-1)}$`));
    assert.deepEqual(verifyGrammarFiles(path.join(root, '.grammars'), { only: [] }), []);
  });

  test('only takes every id of the language table, and zsh stands for the pin of its grammar file, built and reported once', async () => {
    const out = tmp();
    const build = (dir, only) => buildGrammars({ outDir: path.join(out, dir), only, resolveFrom: root, offline: true, cacheDir: path.join(out, 'cache'), shippedDir: path.join(root, '.grammars') });
    try {
      assert.deepEqual((await build('a', ['zsh'])).map((b) => b.language), ['bash']);
      assert.deepEqual((await build('b', ['bash', 'zsh'])).map((b) => b.language), ['bash']);
      const table = await build('c', Object.keys(LANGUAGES));
      assert.deepEqual(table.map((b) => b.wasmFile).sort(), [...new Set(Object.values(LANGUAGES).map((d) => d.wasmFile))].sort());
      assert.deepEqual(verifyGrammarFiles(path.join(out, 'c'), { only: Object.keys(LANGUAGES) }), []);
      mkdirSync(path.join(out, 'empty'));
      for (const only of [['zsh'], ['bash', 'zsh']]) {
        assert.deepEqual(verifyGrammarFiles(path.join(out, 'empty'), { only }).map((p) => [p.language, p.file]), [['bash', 'tree-sitter-bash.wasm'], ['bash', 'tree-sitter-bash.node-types.json']], only.join());
      }
      await assert.rejects(build('d', ['zsh', 'cobol']), /pins no grammar for: cobol$/);
      await assert.rejects(build('e', ['toString']), /pins no grammar for: toString$/);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('the grammars the tests parse with are the pinned bytes', () => {
    assert.deepEqual(verifyGrammarFiles(path.join(root, '.grammars'), { only: Object.keys(LANGUAGES) }), []);
  });
});

describe('the language table', () => {
  test('grammarExtensionForPath: the extension of the file name, .rb for the extension-less Ruby files, nothing for a dotfile or no dot', () => {
    assert.equal(grammarExtensionForPath('src/a/B.Test.ts'), '.ts');
    assert.equal(grammarExtensionForPath('src\\win\\x.PY'), '.PY');
    assert.equal(grammarExtensionForPath('app/Rakefile'), '.rb');
    assert.equal(grammarExtensionForPath('Gemfile'), '.rb');
    assert.equal(grammarExtensionForPath('.eslintrc'), '');
    assert.equal(grammarExtensionForPath('Makefile'), '');
    assert.equal(grammarExtensionForPath(''), '');
  });

  const JSON_ENDINGS = ['.json', '.jsonc', '.code-workspace', '.code-snippets', '.hujson', '.webmanifest', '.jsonld', '.geojson', '.topojson', '.avsc', '.gltf', '.har', '.sarif', '.ipynb', '.tsbuildinfo', '.tfstate', '.code-profile', '.JSON-tmLanguage', '.webapp', '.mcmeta', '.slnlaunch', '.yyp', '.4DForm', '.4DProject'];
  const JSON_NAMES = [
    'bun.lock', 'composer.lock', 'deno.lock', 'flake.lock', 'Pipfile.lock', 'MODULE.bazel.lock', 'Package.resolved', 'mcmod.info',
    '.babelrc', '.swcrc', '.hintrc', '.jshintrc', '.jscsrc', '.jslintrc', '.htmlhintrc', '.ember-cli', '.watchmanconfig', '.arcconfig', '.all-contributorsrc', '.nycrc', '.c8rc', '.bowerrc', '.vuerc', '.auto-changelog', '.autorc', '.imgbotconfig', '.tern-config', '.tern-project', '.secrets.baseline',
  ];
  const languageOfPath = (p) => getLanguageForExtension(grammarExtensionForPath(p));

  test('every JSON ending is JSON, whatever its case', () => {
    for (const ext of JSON_ENDINGS) {
      assert.equal(languageOfPath(`dir/file${ext}`), 'json', ext);
      assert.equal(getLanguageForExtension(ext), 'json', ext);
      assert.equal(getLanguageForExtension(ext.toUpperCase()), 'json', ext);
    }
  });

  test('every file known by its whole name answers the first ending of its language, in its exact case', () => {
    for (const name of JSON_NAMES) {
      assert.equal(grammarExtensionForPath(`app/${name}`), '.json', name);
      assert.equal(grammarExtensionForPath(name), '.json', name);
    }
    for (const name of ['Rakefile', 'Gemfile', 'Guardfile', 'Capfile', 'Brewfile']) assert.equal(grammarExtensionForPath(`app/${name}`), '.rb', name);
    assert.equal(languageOfPath('app/Bun.lock'), null);
    assert.equal(languageOfPath('app/rakefile'), null);
  });

  test('a name that may hold another format, or whose ending belongs to another language, has no language', () => {
    for (const name of ['.eslintrc', '.prettierrc', '.jsfmtrc', '.releaserc', 'yarn.lock', 'a.json5', 'a.jsonl', 'a.ndjson', 'a.map', 'a.yy']) assert.equal(languageOfPath(`app/${name}`), null, name);
  });

  const TOML_NAMES = ['Cargo.lock', 'uv.lock', 'poetry.lock', 'pdm.lock', 'Pipfile'];

  test('the TOML lock files and Pipfile are TOML by their whole name, in that exact case, and .lock belongs to no language', () => {
    for (const name of TOML_NAMES) {
      assert.equal(grammarExtensionForPath(`app/${name}`), '.toml', name);
      assert.equal(grammarExtensionForPath(name), '.toml', name);
    }
    assert.deepEqual([...LANGUAGES.toml.fileNames].sort(), [...TOML_NAMES].sort());
    for (const p of ['app/cargo.lock', 'app/pipfile', 'app/Gemfile.lock', '.cargo/config']) assert.equal(languageOfPath(p), null, p);
    assert.equal(languageOfPath('app/Pipfile.lock'), 'json');
    assert.equal(getLanguageForExtension('.lock'), null);
  });

  test('.css is CSS, .scss is SCSS and .less is Less; .sass and .pcss have no language', () => {
    assert.equal(getLanguageForExtension('.css'), 'css');
    assert.equal(getLanguageForExtension('.scss'), 'scss');
    assert.equal(getLanguageForExtension('.SCSS'), 'scss');
    assert.equal(languageOfPath('a/b.module.css'), 'css');
    for (const name of ['a.sass', 'a.pcss', 'a.postcss']) assert.equal(languageOfPath(name), null, name);
    assert.equal(getLanguageForExtension('.less'), 'less');
    assert.equal(getLanguageForExtension('.LESS'), 'less');
    assert.equal(languageOfPath('a/b.module.less'), 'less');
    assert.equal(getLanguageDisplayName('less'), 'Less');
    assert.deepEqual(LANGUAGES.less.commentTypes, ['comment', 'js_comment']);
    assert.deepEqual(LANGUAGES.less.commentDelimiters, ['/*', '//']);
    assert.equal(LANGUAGES.less.externalScanner, true);
    assert.equal(getLanguageDisplayName('css'), 'CSS');
    assert.equal(getLanguageDisplayName('scss'), 'SCSS');
    assert.deepEqual(LANGUAGES.css.commentTypes, ['block_comment']);
    assert.deepEqual(LANGUAGES.css.commentDelimiters, ['/*']);
    assert.deepEqual(LANGUAGES.scss.commentTypes, ['block_comment', 'inline_comment']);
    assert.deepEqual(LANGUAGES.scss.commentDelimiters, ['/*', '//']);
  });

  test('.html and .htm are HTML; .xhtml, .shtml and .vue have no language', () => {
    assert.equal(getLanguageForExtension('.html'), 'html');
    assert.equal(getLanguageForExtension('.htm'), 'html');
    assert.equal(getLanguageForExtension('.HTML'), 'html');
    assert.equal(languageOfPath('a/index.html'), 'html');
    for (const name of ['a.xhtml', 'a.xht', 'a.shtml', 'a.vue']) assert.equal(languageOfPath(name), null, name);
    assert.equal(getLanguageDisplayName('html'), 'HTML');
    assert.deepEqual(LANGUAGES.html.commentTypes, ['comment']);
    assert.deepEqual(LANGUAGES.html.commentDelimiters, ['<!--']);
  });

  test('.swift is Swift; .swiftinterface and .gyb have no language', () => {
    assert.equal(getLanguageForExtension('.swift'), 'swift');
    assert.equal(getLanguageForExtension('.SWIFT'), 'swift');
    assert.equal(languageOfPath('Package.swift'), 'swift');
    for (const name of ['a.swiftinterface', 'a.swift.gyb', 'a.gyb']) assert.equal(languageOfPath(name), null, name);
    assert.equal(getLanguageDisplayName('swift'), 'Swift');
    assert.deepEqual(LANGUAGES.swift.commentTypes, ['line_comment', 'block_comment']);
    assert.deepEqual(LANGUAGES.swift.commentDelimiters, ['//', '/*']);
    assert.equal(LANGUAGES.swift.externalScanner, true);
  });

  const BASH_ENDINGS = ['.sh', '.bash', '.bats', '.ksh', '.command', '.ebuild', '.eclass'];
  const ZSH_ENDINGS = ['.zsh', '.zsh-theme'];
  const dotted = (names) => names.flatMap((name) => [name, `.${name}`]);
  const BASH_NAMES = [...dotted(['bashrc', 'bash_profile', 'bash_login', 'bash_logout', 'bash_aliases', 'bash_functions', 'kshrc', 'xinitrc', 'xsession']), '.profile', '.envrc', 'PKGBUILD', 'APKBUILD'];
  const ZSH_NAMES = dotted(['zshenv', 'zprofile', 'zshrc', 'zlogin', 'zlogout']);

  test('every ending and whole name of a shell script has its language', () => {
    for (const [language, endings, names] of [['bash', BASH_ENDINGS, BASH_NAMES], ['zsh', ZSH_ENDINGS, ZSH_NAMES]]) {
      for (const ext of endings) {
        assert.equal(languageOfPath(`app/file${ext}`), language, ext);
        assert.equal(getLanguageForExtension(ext.toUpperCase()), language, ext);
      }
      for (const name of names) {
        assert.equal(languageOfPath(`app/${name}`), language, name);
        assert.equal(languageOfPath(name), language, name);
      }
      assert.deepEqual([...LANGUAGES[language].extensions].sort(), [...endings].sort());
      assert.deepEqual([...LANGUAGES[language].fileNames].sort(), [...names].sort());
      assert.equal(LANGUAGES[language].wasmFile, 'tree-sitter-bash.wasm');
      assert.equal(LANGUAGES[language].externalScanner, true);
      assert.deepEqual(LANGUAGES[language].commentTypes, ['comment']);
      assert.deepEqual(LANGUAGES[language].commentDelimiters, ['#']);
    }
    assert.equal(getLanguageDisplayName('bash'), 'Bash');
    assert.equal(getLanguageDisplayName('zsh'), 'Zsh');
  });

  test('a file whose name does not tell a shell script has no language', () => {
    for (const name of ['a.install', 'a.fish', 'a.csh', 'gradlew', 'configure', '.env', 'deploy', 'pkgbuild', 'envrc', 'profile', 'a.sh.in']) assert.equal(languageOfPath(`app/${name}`), null, name);
  });

  test('no name and no ending belongs to two languages, and every ending in the table is lower case', () => {
    const defs = Object.values(LANGUAGES);
    for (const key of ['extensions', 'fileNames']) {
      const all = defs.flatMap((d) => d[key] ?? []);
      assert.equal(new Set(all).size, all.length, key);
    }
    for (const ext of defs.flatMap((d) => d.extensions)) assert.equal(ext, ext.toLowerCase());
    assert.deepEqual([...LANGUAGES.json.fileNames].sort(), [...JSON_NAMES].sort());
    assert.deepEqual([...LANGUAGES.json.extensions].sort(), JSON_ENDINGS.map((e) => e.toLowerCase()).sort());
  });

  test('getLanguageForExtension: case-insensitive, overrides first, never a key of Object.prototype', () => {
    assert.equal(getLanguageForExtension('.TS'), 'typescript');
    assert.equal(getLanguageForExtension('.h'), 'c');
    assert.equal(getLanguageForExtension('.h', { '.h': 'cpp' }), 'cpp');
    assert.equal(getLanguageForExtension('.xyz'), null);
    assert.equal(getLanguageForExtension('constructor'), null);
    assert.equal(getLanguageForExtension('toString', {}), null);
    for (const [ext, lang] of Object.entries(EXTENSION_TO_LANGUAGE)) assert.ok(LANGUAGES[lang].extensions.includes(ext), `${ext} → ${lang}`);
  });

  test('relationLanguageForPath: a .h is C++ when its directory holds C++ sources and no .c; every other file keeps its extension', () => {
    let asked = 0;
    const names = (list) => () => { asked += 1; return list; };
    assert.equal(relationLanguageForPath('a/x.h', names(['x.cpp', 'y.hpp', 'README'])), 'cpp');
    assert.equal(relationLanguageForPath('a/x.h', names(['x.cpp', 'y.C', 'z.c'])), 'c');
    assert.equal(relationLanguageForPath('a/x.h', names(['.hidden', 'x.h'])), 'c');
    assert.equal(relationLanguageForPath('a/x.H', names(['x.cc'])), 'cpp');
    const before = asked;
    assert.equal(relationLanguageForPath('a/x.cpp', names(['x.c'])), 'cpp');
    assert.equal(relationLanguageForPath('a/x.go', names([])), 'go');
    assert.equal(relationLanguageForPath('a/x.unknown', names([])), null);
    assert.equal(asked, before, 'the directory is listed only for a .h');
  });

  test('primaryExtensionForLanguage, getGrammarForExtension and getLanguageDisplayName', () => {
    assert.equal(primaryExtensionForLanguage('cpp'), LANGUAGES.cpp.extensions[0]);
    assert.equal(primaryExtensionForLanguage('nope'), undefined);
    assert.equal(primaryExtensionForLanguage('toString'), undefined);
    assert.deepEqual(getGrammarForExtension('.RS'), { wasmFile: LANGUAGES.rust.wasmFile });
    assert.equal(getGrammarForExtension('.nope'), null);
    assert.equal(getLanguageDisplayName('typescript'), 'TypeScript');
    assert.equal(getLanguageDisplayName('csharp'), 'C#');
    assert.equal(getLanguageDisplayName('go'), 'Go');
    assert.equal(getLanguageDisplayName('madeup'), 'Madeup');
    assert.equal(getLanguageDisplayName(''), '');
    assert.equal(getLanguageDisplayName('constructor'), 'Constructor');
  });
});

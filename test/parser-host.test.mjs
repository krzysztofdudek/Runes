// Parser-host behaviour moved from Yggdrasil's tests/unit/ast (parser.test.ts, parser-concurrency.test.ts, grammar-pins.test.ts): every grammar of the language table loads and finds its comments by the table's commentTypes, loads with the ABI its pin records, a scanner trap poisons neither the next file nor concurrent callers, and a failed grammar load is evicted so a later call retries.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import v8 from 'node:v8';
import vm from 'node:vm';
import * as TreeSitter from 'web-tree-sitter';
import { createParserHost } from '@chrisdudek/runes/ast';
import { LANGUAGES, loadGrammarManifest } from '@chrisdudek/runes/grammars';
import { GRAMMAR_DIR, ROOT, host } from './helpers/tree-sitter.mjs';

describe('every grammar of the language table', () => {
  // Each grammar must load and parse a clean sample, and where the language has comments the table's commentTypes must find exactly the planted ones: a wrong value silently breaks comment scanning for that language.
  const CASES = [
    { ext: '.ts', lang: 'typescript', src: '// line\n/* block */\nconst x = 1;\n', comments: 2 },
    { ext: '.tsx', lang: 'tsx', src: '// line\nconst X = () => <div />;\n', comments: 1 },
    { ext: '.js', lang: 'javascript', src: '// line\n/* block */\nconst x = 1;\n', comments: 2 },
    { ext: '.py', lang: 'python', src: '# a comment\nx = 1  # trailing\n', comments: 2 },
    { ext: '.go', lang: 'go', src: 'package main\n// line\n/* block */\nfunc main() {}\n', comments: 2 },
    { ext: '.rs', lang: 'rust', src: '// line\n/* block */\nfn main() {}\n', comments: 2 },
    { ext: '.java', lang: 'java', src: '// line\n/* block */\nclass A {}\n', comments: 2 },
    { ext: '.cs', lang: 'csharp', src: '// line\n/* block */\nclass A {}\n', comments: 2 },
    { ext: '.c', lang: 'c', src: '// line\n/* block */\nint main() { return 0; }\n', comments: 2 },
    { ext: '.cpp', lang: 'cpp', src: '// line\n/* block */\nint main() { return 0; }\n', comments: 2 },
    { ext: '.php', lang: 'php', src: '<?php\n// line\n# hash\n/* block */\n$x = 1;\n', comments: 3 },
    { ext: '.rb', lang: 'ruby', src: '# a comment\nx = 1\n', comments: 1 },
    { ext: '.json', lang: 'json', src: '// line\n{/* block */ "a": 1, }\n', comments: 2 },
    { ext: '.kt', lang: 'kotlin', src: '// line\n/* block */\nfun main() {}\n', comments: 2 },
    { ext: '.yaml', lang: 'yaml', src: '# a comment\nkey: value\n', comments: 1 },
    { ext: '.toml', lang: 'toml', src: '# a comment\nkey = "value"\n', comments: 1 },
    { ext: '.scss', lang: 'scss', src: '// line\n/* block */\n@use "a";\na { b: c; }\n', comments: 2 },
    // A `//` in a .css file is no comment: the browser reads the start of a rule.
    { ext: '.css', lang: 'css', src: '/* block */\n@import "a.css";\n// not a comment\na { b: c; }\n', comments: 1 },
    // `//` opens a comment in Less, in the middle of a value too; in an unquoted url() it is part of the address.
    { ext: '.less', lang: 'less', src: '// line\n/* block */\n@import "a";\na { b: 1px //"q"\n; c: url(//cdn/a.png); d: "//e"; }\n', comments: 3 },
    { ext: '.html', lang: 'html', src: '<!DOCTYPE html>\n<!-- c -->\n<p>x</p>\n', comments: 1 },
    { ext: '.swift', lang: 'swift', src: '// line\n/* block /* nested */ */\nfunc main() {}\n', comments: 2 },
    { ext: '.sh', lang: 'bash', src: '#!/bin/sh\n# a comment\n. ./lib.sh  # trailing\necho "# no comment" $#\n', comments: 3 },
    { ext: '.zsh', lang: 'zsh', src: '# a comment\nsource ./lib.zsh  # trailing\n', comments: 2 },
  ];

  it('the cases cover the whole table', () => {
    assert.deepEqual(CASES.map((c) => c.lang).sort(), Object.keys(LANGUAGES).sort());
  });

  for (const { ext, lang, src, comments } of CASES) {
    it(`parses ${ext} (${lang}) cleanly and its commentTypes find ${comments} comment(s)`, async () => {
      await host.withParsedFile(`foo${ext}`, src, (tree) => {
        assert.ok(tree.rootNode.childCount > 0);
        assert.equal(tree.rootNode.hasError, false);
        const found = LANGUAGES[lang].commentTypes.flatMap((t) => tree.rootNode.descendantsOfType(t));
        assert.equal(found.length, comments);
      });
    });
  }

  const pins = new Map(loadGrammarManifest().grammars.map((g) => [g.wasmFile, g]));
  for (const def of Object.values(LANGUAGES)) {
    it(`${def.id}: loads on the pinned runtime with the ABI its pin records`, async () => {
      await TreeSitter.Parser.init();
      const lang = await TreeSitter.Language.load(path.join(GRAMMAR_DIR, def.wasmFile));
      assert.equal(typeof pins.get(def.wasmFile)?.abi, 'number', `the pin of ${def.wasmFile} records no abi`);
      assert.equal(lang.abiVersion, pins.get(def.wasmFile).abi);
    });
  }
});

describe('what the HTML grammar reads (docs/languages/html.md)', () => {
  const parse = (src, read) => host.withParsedFile('a.html', src, (tree) => read(tree.rootNode));
  const texts = (root, type) => root.descendantsOfType(type).map((n) => n.text);

  it('a page with a comment, and > and & in its text, reads without an error', async () => {
    await parse('<!DOCTYPE html>\n<html><body><!-- c --><p>a > b & c</p></body></html>\n', (root) => {
      assert.equal(root.hasError, false);
      assert.deepEqual(texts(root, 'comment'), ['<!-- c -->']);
    });
  });

  for (const comment of ['<!-->', '<!--->', '<!-- a --!>', '<!-- a -- b -->']) {
    it(`ends the comment ${comment} where a browser does`, async () => {
      await parse(`${comment}<p>x</p>\n`, (root) => {
        assert.equal(root.hasError, false);
        assert.deepEqual(texts(root, 'comment'), [comment]);
        assert.deepEqual(texts(root, 'element'), ['<p>x</p>']);
      });
    });
  }

  it('a comment nobody closed runs to the end of the file', async () => {
    await parse('<p>x</p><!-- a <img src="a.png">', (root) => {
      assert.equal(root.hasError, false);
      assert.deepEqual(texts(root, 'comment'), ['<!-- a <img src="a.png">']);
      assert.deepEqual(texts(root, 'void_element'), []);
    });
  });

  it('an image inside <textarea> is text and no element', async () => {
    await parse('<textarea><img src="a.png"></textarea>\n', (root) => {
      assert.equal(root.hasError, false);
      assert.deepEqual(texts(root, 'tag_name'), ['textarea', 'textarea']);
    });
  });

  it('attributes stand in start_tag, self_closing_tag and void_element', async () => {
    await parse('<div a="1"><svg><path b="2"/></svg><img c="3"></div>\n', (root) => {
      assert.equal(root.hasError, false);
      assert.deepEqual(root.descendantsOfType('attribute').map((n) => [n.parent.type, n.text]), [['start_tag', 'a="1"'], ['self_closing_tag', 'b="2"'], ['void_element', 'c="3"']]);
    });
  });

  it('32 KB of comments nobody closed are one comment', async () => {
    const src = '<!--'.repeat(8192);
    await parse(src, (root) => {
      assert.equal(root.hasError, false);
      assert.deepEqual(texts(root, 'comment'), [src]);
    });
  });
});

describe('what the JSON grammar accepts (docs/languages/json.md)', () => {
  const parse = (src, read) => host.withParsedFile('a.json', src, (tree) => read(tree.rootNode));
  const hasError = (src) => parse(src, (root) => root.hasError);

  const ACCEPTED = [
    '{"a": [1, -2.5e-3, true, false, null, "\\u0041"]}', '1e+10', '[1E+2]',
    '// c\n{}', '/* c */ [1]', '{"a": /* c */ 1 // d\n}', '1 // c',
    '[1, 2,]', '{"a": 1,}', '[1, // c\n]', '{"a": [{},],}',
    // Not strict JSON, and passed all the same: a tree without errors does not prove strict JSON.
    '1.e+5', '01e+5',
  ];
  for (const src of ACCEPTED) {
    it(`reads ${JSON.stringify(src)} without an error`, async () => {
      assert.equal(await hasError(src), false);
    });
  }

  const REFUSED = ['[,]', '{,}', '[1,,2]', '[1,,]', '[1 2]', '# c\n1', "'x'", "{'a': 1}", '{a: 1}', '0x1F', '.5'];
  for (const src of REFUSED) {
    it(`reports an error for ${JSON.stringify(src)}`, async () => {
      assert.equal(await hasError(src), true);
    });
  }

  it('a comma after the last entry is an unnamed "," before the closing bracket, and the named children are the entries', async () => {
    for (const [src, named] of [['[1, 2,]', ['number', 'number']], ['{"a": 1,}', ['pair']]]) {
      await parse(src, (root) => {
        const container = root.firstChild;
        assert.deepEqual(container.namedChildren.map((n) => n.type), named);
        const comma = container.child(container.childCount - 2);
        assert.equal(comma.type, ',');
        assert.equal(comma.isNamed, false);
      });
    }
  });

  it('a // comment ends at an LF, so with lone CR line ends it runs to the end of the file without an error', async () => {
    await parse('[1] // c\r[2]\r', (root) => {
      assert.equal(root.hasError, false);
      assert.deepEqual(root.namedChildren.map((n) => n.type), ['array', 'comment']);
    });
  });

  it('commentDelimiters are // and /*', () => {
    assert.deepEqual(LANGUAGES.json.commentDelimiters, ['//', '/*']);
  });
});

describe('what the TOML grammar accepts (docs/languages/toml.md)', () => {
  const hasError = (src) => host.withParsedFile('a.toml', src, (tree) => tree.rootNode.hasError);

  const ACCEPTED = [
    // TOML 1.0, spaces and tabs after a line-ending backslash (toml-test string/ends-in-whitespace-escape, string/multiline, string/multiline-empty).
    'a = """x \\  \n  y"""\n', 'a = """x \\\t\r\n  y"""\r\n', 'a = """\\ \n  """\n', 'a = """\\\t \n\n \\  \n"""\n',
    // TOML 1.1.
    't = {\n  a = 1, # c\n  b = 2\n}\n', 't = {\r\n}\r\n', 'a = { x = 1, }\n', 'a = {\n x = 1\n ,\n}\n', 'a = {\n x = [\n1],\n}\n',
    'a = 07:32\n', 'a = 2010-02-03 14:15\n', 'a = 1979-05-27T07:32Z\n', 'a = 1979-05-27T07:32-07:00\n',
    'a = "\\e[0m"\n', 'a = "\\x61"\n', 'a = """\\x41"""\n', '"\\x41" = 1\n',
    // Not valid TOML, and passed all the same: a tree without errors does not prove valid TOML.
    'a = 1\na = 2\n', '[t]\n[t]\n', 'a = 2023-02-30\n', 'a = 2023-02-30 07:32\n',
  ];
  for (const src of ACCEPTED) {
    it(`reads ${JSON.stringify(src)} without an error`, async () => {
      assert.equal(await hasError(src), false);
    });
  }

  const REFUSED = ['a = "\\x4"\n', 'a = "\\q"\n', 'a = 07\n', 'a = 07:32.5\n', 't = {,}\n', 't = { a = 1,, }\n', 't = { a = 1\n b = 2 }\n', 't = { a =\n 1 }\n', 'a = """x \\  y"""\n', 't = { a = 1\n'];
  for (const src of REFUSED) {
    it(`reports an error for ${JSON.stringify(src)}`, async () => {
      assert.equal(await hasError(src), true);
    });
  }

  it('a long inline table over many lines reads without an error', async () => {
    assert.equal(await hasError(`t = {\n${Array.from({ length: 20000 }, (_, i) => `  k${i} = 1, # c\n`).join('')}}\n`), false);
  });

  it('an inline table over several lines has its pairs, its commas and its comments as children, and no node for a line end', async () => {
    await host.withParsedFile('a.toml', 't = {\n  a = 1, # c\n  b = 2,\n}\n', (tree) => {
      const table = tree.rootNode.firstChild.namedChildren[1];
      assert.equal(table.type, 'inline_table');
      assert.deepEqual(table.children.map((n) => n.type), ['{', 'pair', ',', 'comment', 'pair', ',', '}']);
    });
  });
});

describe('what the YAML reader reads (docs/languages/yaml.md)', () => {
  const read = (src, fn) => host.withParsedFile('a.yaml', src, (tree) => fn(tree.rootNode));
  const hasError = (src) => read(src, (root) => root.hasError);
  const keys = (root) => root.descendantsOfType('block_mapping_pair').map((pair) => pair.childForFieldName('key').text);
  const lines = (count, eol) => Array.from({ length: count }, (_, i) => `k${i}: 1${eol}`).join('');

  for (const [name, eol, count] of [['LF', '\n', 40000], ['CRLF', '\r\n', 20000]]) {
    it(`reads a file of ${count} lines with ${name} to its end`, async () => {
      await read(lines(count, eol), (root) => {
        assert.equal(root.hasError, false);
        assert.equal(keys(root).length, count);
        assert.equal(keys(root).at(-1), `k${count - 1}`);
      });
    });
  }

  it('reads a comment past column 32767 and what follows it', async () => {
    await read(`a: 1${' '.repeat(40000)}# c\nb: 2\n`, (root) => {
      assert.equal(root.hasError, false);
      assert.deepEqual(keys(root), ['a', 'b']);
    });
  });

  for (const bad of ['x: -', 'x: a: b', '{{- if .x }}', '<<<<<<< HEAD']) {
    it(`reads the rest of a file after the bad line ${JSON.stringify(bad)}`, async () => {
      const all = lines(64, '\n').split('\n');
      all.splice(32, 0, bad);
      await read(all.join('\n'), (root) => {
        assert.equal(root.hasError, true);
        const found = new Set(keys(root));
        const lost = Array.from({ length: 64 }, (_, i) => `k${i}`).filter((k) => !found.has(k));
        assert.ok(lost.length <= 1, `lost ${lost.join(' ')}`);
      });
    });
  }

  it('reports a null byte with an error, and reads the lines after it as a document of their own', async () => {
    await read('a:\n  x: b\0c\n  d: 1\n', (root) => {
      assert.equal(root.hasError, true);
      assert.deepEqual(keys(root), ['a', 'x', 'd']);
      const [document] = root.descendantsOfType('document');
      assert.equal(document.text.trim(), 'd: 1');
    });
    assert.equal(await hasError('a: 1\n\0'), true);
  });

  it('reads no pair among the children of a key when a bad line stands before the first of them, and reads on after them', async () => {
    await read('a:\n  {{- if .x }}\n  b: 1\n  {{- end }}\n  c: 2\nd: 3\n', (root) => {
      assert.equal(root.hasError, true);
      assert.deepEqual(keys(root), ['a', 'd']);
    });
    await read('a:\n  b: 1\n  {{- if .x }}\n  c: 2\n  {{- end }}\nd: 3\n', (root) => assert.deepEqual(keys(root), ['a', 'b', 'c', 'd']));
  });

  it('gives no comment node for a comment behind a mistake or right below it', async () => {
    await read('a: 1\nb: x: y # c\n# d\n# e\nf: 2\n# g\n', (root) => {
      assert.equal(root.hasError, true);
      assert.deepEqual(keys(root), ['a', 'b', 'f']);
      assert.deepEqual(root.descendantsOfType('comment').map((node) => node.text), ['# g']);
    });
  });

  it('can put what follows a bad line in the wrong place, always in a file with an error', async () => {
    await read('s:\n  p:\n  {{- if .x }}\n  - n: 1\n', (root) => {
      assert.equal(root.hasError, true);
      const s = root.descendantsOfType('block_mapping_pair').find((pair) => pair.childForFieldName('key').text === 's');
      assert.equal(s.childForFieldName('value').text.trim(), '- n: 1');
    });
    await read('<<<<<<< HEAD\nd: one\n  two\nt: obj\n', (root) => {
      assert.equal(root.hasError, true);
      const [pair] = root.descendantsOfType('block_mapping_pair');
      assert.equal(pair.text, ': obj');
      assert.equal(pair.childForFieldName('key'), null);
    });
  });

  // Counted in calls, not in time: a line of this length takes many seconds, and the budget is the tenth call.
  for (const run of ['"', '*a ', "'' "]) {
    it(`lets progressCallback stop a damaged line of ${JSON.stringify(run)} repeated`, async () => {
      let calls = 0;
      await assert.rejects(host.withParsedFile('a.yaml', `a: [x, ${run.repeat(100000)}\nd: 1\n`, () => assert.fail('the parse ended'), undefined, { progressCallback: () => ++calls === 10 }), { code: 'EPARSESTOPPED' });
      assert.equal(calls, 10);
    });
  }

  // 510 and 602 bytes: the reader of 0.7.2 wrote past its buffer from 254 levels on.
  it('reads 252 levels of nesting, reports more as an error, and reads the next file cleanly', async () => {
    assert.equal(await hasError(`${'- '.repeat(252)}x\n`), false);
    for (const levels of [253, 254, 300, 100000]) assert.equal(await hasError(`${'- '.repeat(levels)}x\n`), true);
    assert.equal(await hasError('a: 1\nb: [x]\n'), false);
  });

  it('reads 5000 levels of nested flow collections without an error', async () => {
    for (const [open, close] of [['[', ']'], ['{a: ', '}']]) assert.equal(await hasError(`${open.repeat(5000)}x${close.repeat(5000)}\n`), false);
  });

  // The runtime makes no call to progressCallback inside one token, so nothing in this process could stop a reader that stalls in one. These texts are read in a process of their own, which is killed when it hangs.
  const readApart = (texts) => {
    const child = `
      const { host } = await import(${JSON.stringify(new URL('./helpers/tree-sitter.mjs', import.meta.url).href)});
      const found = {};
      for (const [name, src, type] of ${texts}) {
        found[name] = await host.withParsedFile('a.yaml', src, ({ rootNode }) => [rootNode.hasError, ...rootNode.descendantsOfType(type).map((node) => node.startPosition.column + ' ' + node.text.replace(/([ \\t\\n1])\\1{8,}|(\\r\\n ){9,}/g, '<run>'))]);
      }
      console.log(JSON.stringify(found));
    `;
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', child], { encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL' });
    assert.equal(run.signal, null, 'the reader hangs');
    assert.equal(run.status, 0, run.stderr);
    return JSON.parse(run.stdout);
  };

  for (const column of [32767, 32768, 65536, 100000]) {
    it(`reads what stands at column ${column}`, () => {
      const found = readApart(`((at) => [
        ['mapping', 'a:\\n' + at + 'b: 1\\n' + at + 'c: 2\\nd: 3\\n', 'block_mapping_pair'],
        ['list', 'a:\\n' + at + '- 1\\n' + at + '- 2\\nd: 3\\n', 'block_sequence_item'],
        ['flow', 'a:\\n' + at + '[b]\\nd: 3\\n', 'flow_sequence'],
        ['plain', 'a:\\n' + at + 'b\\nd: 3\\n', 'string_scalar'],
        ['quoted', 'a: "x\\n' + at + 'y"\\nd: 3\\n', 'double_quote_scalar'],
        ['block', 'a: |\\n' + at + 'b\\nd: 3\\n', 'block_scalar'],
      ])(' '.repeat(${column}))`);
      assert.deepEqual(found, {
        mapping: [false, `0 a:\n<run>b: 1\n<run>c: 2`, `${column} b: 1`, `${column} c: 2`, '0 d: 3'],
        list: [false, `${column} - 1`, `${column} - 2`],
        flow: [false, `${column} [b]`],
        plain: [false, '0 a', `${column} b`, '0 d'],
        quoted: [false, '3 "x\n<run>y"'],
        block: [false, '3 |\n<run>b'],
      });
    });
  }

  // 950272 is 32768 more than a multiple of 65536: a 16-bit count of it is negative.
  for (const [name, src] of [
    ['spaces after an error', `'a: b: ' + ' '.repeat(950272) + 'c\\nd: 1\\n'`],
    ['tabs after an error', `'a: b: ' + '\\t'.repeat(950272) + 'c\\nd: 1\\n'`],
    ['digits after an error', `'a: b: ' + '1'.repeat(950272) + '\\nd: 1\\n'`],
    ['blank lines before a wrong indentation', `'a:\\n    b: 1' + '\\n'.repeat(950272) + '  c: 1\\nd: 1\\n'`],
    ['CRLF lines of blanks before a wrong indentation', `'a:\\n    b: 1' + '\\r\\n '.repeat(316757) + '\\r\\n  c: 1\\nd: 1\\n'`],
  ]) {
    it(`passes a long run of ${name} in one go, not a character at a time`, () => {
      assert.deepEqual(readApart(`[['text', ${src}, 'comment']]`), { text: [true] });
    });
  }

  it('reads a version and a tag handle of 65536 characters', async () => {
    assert.equal(await hasError(`%YAML ${'1'.repeat(65536)}.2\n---\na: 1\n`), false);
    assert.equal(await hasError(`a: !${'h'.repeat(65536)}!t 1\n`), false);
  });

  for (const bad of ['{{- if .x }}', '{{/* c */}}\n{{- if .x }}', '<<<<<<< HEAD', '\tx: 1', '@x', '# c\n{{- if .x }}', '---\n{{- if .x }}', '{{- if .x }}\n---', "x: 'y"]) {
    it(`reads the file after a bad line before its first entry: ${JSON.stringify(bad)}`, async () => {
      await read(`${bad}\n${lines(64, '\n')}`, (root) => {
        assert.equal(root.hasError, true);
        const found = new Set(keys(root));
        const lost = Array.from({ length: 64 }, (_, i) => `k${i}`).filter((k) => !found.has(k));
        assert.ok(lost.length <= 1, `lost ${lost.join(' ')}`);
      });
    });
  }

  it('loses the pairs after a bad line with 200 characters after the mistake, unless it is the first line', async () => {
    const long = 'word '.repeat(40);
    const entries = (root) => root.descendantsOfType('block_mapping_pair').filter((pair) => /^k\d+: 1$/.test(pair.text)).length;
    await read(`a: 1\nb: c: ${long}\n${lines(64, '\n')}`, (root) => {
      assert.equal(root.hasError, true);
      assert.equal(entries(root), 0);
    });
    await read(`{{- if ${long}}}\n${lines(64, '\n')}`, (root) => {
      assert.equal(root.hasError, true);
      assert.equal(entries(root), 64);
    });
  });

  it('loses the file after a double quote that opens before its first entry and never closes', async () => {
    await read(`"x\n${lines(64, '\n')}`, (root) => {
      assert.equal(root.hasError, true);
      assert.deepEqual(keys(root), []);
    });
  });

  const UNCHANGED = [
    ['a: 1\nb: two\n', '(stream (document (block_node (block_mapping (block_mapping_pair key: (flow_node (plain_scalar (string_scalar))) value: (flow_node (plain_scalar (integer_scalar)))) (block_mapping_pair key: (flow_node (plain_scalar (string_scalar))) value: (flow_node (plain_scalar (string_scalar))))))))'],
    ['- a\n- [b, {c: d}]\n', '(stream (document (block_node (block_sequence (block_sequence_item (flow_node (plain_scalar (string_scalar)))) (block_sequence_item (flow_node (flow_sequence (flow_node (plain_scalar (string_scalar))) (flow_node (flow_mapping (flow_pair key: (flow_node (plain_scalar (string_scalar))) value: (flow_node (plain_scalar (string_scalar)))))))))))))'],
    ['%YAML 1.2\n---\n&a k: |\n  text\nl: *a # c\n...\n', '(stream (document (yaml_directive (yaml_version)) (block_node (block_mapping (block_mapping_pair key: (flow_node (anchor (anchor_name)) (plain_scalar (string_scalar))) value: (block_node (block_scalar))) (block_mapping_pair key: (flow_node (plain_scalar (string_scalar))) value: (flow_node (alias (alias_name)))) (comment)))))'],
  ];
  for (const [src, tree] of UNCHANGED) {
    it(`keeps the tree of ${JSON.stringify(src)}`, async () => {
      assert.equal(await read(src, (root) => root.toString()), tree);
    });
  }

  // Not valid YAML (yaml-test-suite QLJ7, S98Z, SF5V, Y79Y/000), and passed all the same.
  const PASSED = ['%TAG !p! tag:x,2000:\n--- !p!B\na: b\n--- !p!B\nc: d\n', 'x: >\n \n  \n   \n # c\n', '%YAML 1.2\n%YAML 1.2\n---\n', 'foo: |\n \t\nbar: 1\n'];
  for (const src of PASSED) {
    it(`does not report ${JSON.stringify(src)}`, async () => {
      assert.equal(await hasError(src), false);
    });
  }

  // Valid YAML, or YAML that other tools load, and refused all the same.
  const REFUSED = ['{? d}\n', '[? d]\n', 'a: 1\n...\n\uFEFF---\nb: 1\n', 'a: "x\ny"\n', 'x:\n  a: [\n    b\n ]\n'];
  for (const src of REFUSED) {
    it(`reports an error for ${JSON.stringify(src)}`, async () => {
      assert.equal(await hasError(src), true);
    });
  }

  it('names a number followed by a tab a string, and reads "..." alone as an empty document', async () => {
    assert.match(await read('a: 80\t\n', (root) => root.toString()), /value: \(flow_node \(plain_scalar \(string_scalar\)\)\)/);
    assert.equal(await read('...\n', (root) => root.descendantsOfType('document').length), 1);
  });
});

describe('what the stylesheet grammars read (docs/languages/stylesheets.md)', () => {
  const read = (ext, src, fn) => host.withParsedFile(`a${ext}`, src, (tree) => fn(tree.rootNode));

  for (const [src, rules] of [['.a { .b& { c: d; } }', 2], ['.a { && { c: d; } }', 2], ['.a { b& { c: d; } }', 2], ['.a { b:hover& { c: d; } }', 2], ['.a { [x]& { c: d; } }', 2]]) {
    it(`CSS reads ${src} as a nested rule, without an error`, async () => {
      await read('.css', src, (root) => {
        assert.equal(root.hasError, false);
        assert.equal(root.descendantsOfType('rule_set').length, rules);
        assert.ok(root.descendantsOfType('parent_selector').length > 0);
      });
    });
  }

  for (const src of ['/* #{a "b} */\n', '.a { content: "#{x}"; }\n']) {
    it(`CSS reads ${JSON.stringify(src)} without an error: #{ is no interpolation there`, async () => {
      await read('.css', src, (root) => {
        assert.equal(root.hasError, false);
        assert.deepEqual(root.descendantsOfType('interpolation'), []);
      });
    });
  }

  for (const [ext, rule] of [['.css', '/* c */\n@import "a.css";\n.a { b: url(a.png); .c& { d: e; } }\n'], ['.scss', '// c\n@use "a";\n.a { b: url(a.png); .c-#{$d} { e: f; } }\n']]) {
    it(`${ext}: a long repeated text parses without an error`, async () => {
      await read(ext, rule.repeat(5000), (root) => assert.equal(root.hasError, false));
    });
  }
});

describe('what the Less grammar reads (docs/languages/less.md)', () => {
  const parse = (src, read) => host.withParsedFile('a.less', src, (tree) => read(tree.rootNode));
  const hasError = (src) => parse(src, (root) => root.hasError);
  const texts = (root, type) => root.descendantsOfType(type).map((n) => n.text);

  it('reads // inside a value as the comment it is, and // in a url() without quotes as part of the address', async () => {
    await parse('a: 1px, //"q"; @import "b";\n', (root) => {
      assert.equal(root.hasError, false, root.toString());
      assert.deepEqual(texts(root, 'js_comment'), ['//"q"; @import "b";']);
      assert.deepEqual(root.descendantsOfType('import_statement'), []);
    });
    await parse('a { b: 1px //x\n; }\n', (root) => {
      assert.equal(root.hasError, false, root.toString());
      assert.deepEqual(texts(root, 'js_comment'), ['//x']);
    });
    await parse('a { b: url(//cdn/a.png); }\n', (root) => {
      assert.equal(root.hasError, false, root.toString());
      assert.deepEqual(root.descendantsOfType(['js_comment', 'comment']), []);
      assert.deepEqual(texts(root, 'plain_value'), ['//cdn/a.png']);
    });
  });

  for (const [src, type] of [['a { &:extend(.a all); }\n', 'extend_all'], ['.b:extend(.a all) {}\n', 'extend_all'], ['a { x: @m[k]; }\n', 'lookup_expression'], ['a { x: @m[@k][j]; }\n', 'lookup_expression']]) {
    it(`reads ${JSON.stringify(src)} without an error, with its ${type}`, async () => {
      await parse(src, (root) => {
        assert.equal(root.hasError, false, root.toString());
        assert.equal(root.descendantsOfType(type).length, 1, root.toString());
      });
    });
  }

  for (const [src, address] of [['a { b: url(\n  "a.png"\n  ); }\n', 'string_value'], ['a { b: url(\n  a.png\n); }\n', 'plain_value'], ['@import url(\n"a"\n);\n', 'string_value']]) {
    it(`reads a url() over several lines: ${JSON.stringify(src)}`, async () => {
      await parse(src, (root) => {
        assert.equal(root.hasError, false, root.toString());
        const [call] = root.descendantsOfType('call_expression');
        assert.equal(call.descendantsOfType('function_name')[0].text, 'url');
        assert.equal(call.descendantsOfType(address).length, 1, root.toString());
      });
    });
  }

  it('reads an address with a space in a url() over several lines as one value', async () => {
    await parse('a { b: url(\n a b.png\n); }\n', (root) => {
      assert.equal(root.hasError, false, root.toString());
      assert.equal(root.descendantsOfType('plain_value').length, 1, root.toString());
    });
  });

  it('names its nodes as the table of the page says, not as CSS and SCSS do', async () => {
    const src = '@import "a";\n@a: ~"b";\n.r { color: url(c.png); }\n/* d */\n// e\n';
    await parse(src, (root) => {
      assert.equal(root.hasError, false, root.toString());
      assert.deepEqual(root.namedChildren.map((n) => n.type), ['import_statement', 'declaration', 'rule_set', 'comment', 'js_comment']);
      assert.deepEqual(texts(root, 'string_value'), ['"a"', '~"b"']);
      assert.deepEqual(texts(root, 'function_name'), ['url']);
      assert.deepEqual(texts(root, 'property_name'), ['@a', 'color']);
      assert.equal(root.descendantsOfType('block').length, 1);
    });
  });

  // The page "What the grammar does not read": each form gives an error.
  const REFUSED = [
    'a: "x\ny";\n', '(~".x") { a: b; }\n', 'a { b: c !ie; }\n', '@scope (.a) { b { c: d } }\n', 'a { border-${a}-b: 1; }\n', '.1mixin() {}\n', 'a { .1mixin(); }\n',
    '@container @a (min-width: 1px) { b { c: d } }\n', '@media #ns.m()[@a] { b { c: d } }\n', 'a:not ([tabindex]) { c: d; }\n',
  ];
  for (const src of REFUSED) {
    it(`reports an error for ${JSON.stringify(src)}`, async () => {
      assert.equal(await hasError(src), true);
    });
  }

  it('splits a default value at its comma when ; stands between the parameters, without an error', async () => {
    await parse('.m(@a: 1, 2; @b: 3) {}\n', (root) => {
      assert.equal(root.hasError, false, root.toString());
      assert.equal(root.descendantsOfType('parameter').length, 3);
    });
  });

  // Without the second patch this text takes gigabytes, and no progressCallback stops the reader inside it, so it is read in a process of its own.
  for (const head of ['f(* ', 'a: f(* ']) {
    it(`reads 32 KB of ${head.trim()} within 512 MiB`, () => {
      const child = `
        const { host } = await import(${JSON.stringify(new URL('./helpers/tree-sitter.mjs', import.meta.url).href)});
        await host.withParsedFile('a.less', ${JSON.stringify(head)}.repeat(Math.ceil(32768 / ${head.length})), ({ rootNode }) => rootNode.hasError);
        console.log(process.resourceUsage().maxRSS);
      `;
      const run = spawnSync(process.execPath, ['--max-old-space-size=512', '--input-type=module', '-e', child], { encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL' });
      assert.equal(run.signal, null, 'the reader hangs');
      assert.equal(run.status, 0, run.stderr);
      assert.ok(Number(run.stdout) < 512 * 1024, `${run.stdout.trim()} KiB`);
    });
  }
});

describe('what the Swift grammar reads', () => {
  const parse = (src, read) => host.withParsedFile('a.swift', src, (tree) => read(tree.rootNode));
  const words = (root) => {
    const found = [];
    const open = [root];
    while (open.length > 0) {
      const node = open.pop();
      if (node.childCount === 0) found.push(node.text);
      else open.push(...node.children);
    }
    return found;
  };
  const clean = (src) => parse(src, (root) => {
    assert.equal(root.hasError, false, root.toString());
    assert.deepEqual(root.descendantsOfType('inactive_code'), []);
    return words(root);
  });

  const FORMS = [
    ['@_documentation', '@_documentation(visibility: private)\nfunc f() {}\n'],
    ['@_lifetime', '@_lifetime(borrow x)\nfunc f(x: Int) {}\n'],
    ['@_specialize', '@_specialize(exported: true, where T == Int)\nfunc f<T>(t: T) {}\n'],
    ['@specialized', '@specialized(where T == Int)\nfunc f<T>(t: T) {}\n'],
    ['@abi', '@abi(func g())\nfunc f() {}\n'],
    ['a name of one\'s own in @available', '@available(FoundationPreview, *)\nfunc f() {}\n'],
    ['objectFormat in #if', '#if objectFormat(ELF)\nfunc f() {}\n#endif\n'],
  ];
  for (const [name, src] of FORMS) {
    it(`reads ${name}`, async () => {
      assert.ok((await clean(src)).includes('f'));
    });
  }

  for (const head of ['if x < 1e-6 {\n  }', 'while x > 1e-6 {\n  }', 'guard x > 1e-6 else { return }', 'switch x * 1e-6 {\n  default: break\n  }', 'for y in stride(from: 0, to: x, by: 1e-6) {\n  }']) {
    it(`reads 1e-6 in ${head.split(' ')[0]}`, async () => {
      const src = `func f(x: Double) {\n  ${head}\n}\n`;
      await clean(src);
      await parse(src, (root) => assert.deepEqual(root.descendantsOfType('floating_point_literal').map((node) => node.text), ['1e-6']));
    });
  }

  for (const condition of ['swift(>=6.0)', 'compiler(<5)']) {
    it(`reads both branches of #if ${condition}`, async () => {
      const found = await clean(`#if ${condition}\nstruct Newer {}\n#else\nstruct Older {}\n#endif\n`);
      assert.ok(found.includes('Newer') && found.includes('Older'), found.join(' '));
    });

    it(`gives an error for broken text in a branch of #if ${condition}`, async () => {
      await parse(`#if ${condition}\nstruct ) ] {\n#endif\n`, (root) => {
        assert.equal(root.hasError, true);
        assert.deepEqual(root.descendantsOfType('inactive_code'), []);
      });
    });
  }

  const SOURCE = '// a\nimport Foundation\n/* b */\nstruct Card {\n  var title: String\n}\n';
  for (const [name, src] of [['CRLF', SOURCE.replaceAll('\n', '\r\n')], ['lone CR', SOURCE.replaceAll('\n', '\r')], ['a byte order mark', `\uFEFF${SOURCE}`]]) {
    it(`reads ${name}`, async () => {
      await parse(src, (root) => {
        assert.equal(root.hasError, false, root.toString());
        assert.equal(root.descendantsOfType('line_comment').length, 1);
        assert.equal(root.descendantsOfType('block_comment').length, 1);
        assert.ok(words(root).includes('Card'));
      });
    });
  }

  it('finds no comment in a string or a regular expression', async () => {
    const src = 'let a = "// no /* no */"\nlet b = """\n  // no\n  /* no */\n  """\nlet c = #"// no"#\nlet d = /\\/\\/ no/\nlet e = 1 // yes\n';
    await parse(src, (root) => {
      assert.equal(root.hasError, false, root.toString());
      assert.deepEqual(root.descendantsOfType(['line_comment', 'block_comment']).map((node) => node.text), ['// yes']);
    });
  });

  for (const [name, src] of [['nested brackets', '('.repeat(8192)], ['blank lines after an error', `let = )\n${'\n'.repeat(8192)}`]]) {
    it(`can be stopped while it reads ${name}`, async () => {
      let calls = 0;
      const stop = { progressCallback: () => ++calls === 5 };
      await assert.rejects(host.withParsedFile('a.swift', src, () => {}, undefined, stop), { code: 'EPARSESTOPPED' });
      assert.equal(calls, 5);
    });
  }

  it('reads a chain of 10,000 calls', async () => {
    const found = await clean(`let x = a${'.f()'.repeat(10000)}\n`);
    assert.equal(found.filter((word) => word === 'f').length, 10000);
  });
});

describe('what the grammar of shell scripts reads (docs/languages/shell.md)', () => {
  const read = (src, fn, path = 'a.sh') => host.withParsedFile(path, src, (tree) => fn(tree.rootNode));
  const commands = (root) => root.descendantsOfType('command').map((node) => node.childForFieldName('name')?.text ?? null);

  it('bash and zsh have one grammar file, and one digest', () => {
    assert.match(host.grammarDigestForLanguage('bash'), /^[0-9a-f]{64}$/);
    assert.equal(host.grammarDigestForLanguage('zsh'), host.grammarDigestForLanguage('bash'));
  });

  // Each of these lost a command or gave an error with tree-sitter-bash 0.25.1. A command without a name (null) is an assignment or a redirection alone.
  const KEPT = [
    ['a=1 b=2\nsource ./lib.sh\n', [null, 'source']],
    ['IFS=x s=(`a`)\nIFS="$O"\nfor s in "${a[@]}"; do source "$s"; done\n', [null, 'a', null, 'source']],
    ['echo a\n\\source ./lib.sh\n', ['echo', '\\source']],
    ['A=1\n\\. ./lib.sh\n', [null, '\\.']],
    ['if ! { [ -f a ]; }; then b; fi\n', ['[', 'b']],
    ['cat <<PY\nPY; not the end\nx\nPY\nb\n', ['cat', 'b']],
    ['a | b | c\nd <<E\nx\nE\n', ['a', 'b', 'c', 'd']],
    ['time a | b\n', ['a', 'b']],
    ['coproc N { a; }\n', ['a']],
    ['cat <<E; b\nx\nE\nc\n', ['cat', 'b', 'c']],
    ['cat <<E >f | b\nx\nE\n', ['cat', 'b']],
    ['cat >f <<<"x"\n', ['cat']],
    ['for a do b; done\n', ['b']],
    ['a <>f\n', ['a']],
    ['echo $((10#$n))\n', ['echo']],
    ['echo "${x:+ (${y})}"\n', ['echo']],
    ['y="${x%%]*}"\n', [null]],
    ['case $x in *"a b"*"c"*) d;; esac\n', ['d']],
    ['[[ (a == b) && ! (c =~ d) ]]\n', []],
    ['x=1 >f\n', [null]],
    ['r() while a; do b; done\n', ['a', 'b']],
    ['x=${ a; }\n', [null, 'a']],
    ['echo ==; source lib.sh\n', ['echo', 'source']],
  ];
  for (const [src, names] of KEPT) {
    it(`reads ${JSON.stringify(src)} without an error, with every command`, async () => {
      await read(src, (root) => {
        assert.equal(root.hasError, false, root.toString());
        assert.deepEqual(commands(root), names);
      });
    });
  }

  it('gives an error for a base glued to an expansion, the known gap', async () => {
    for (const src of ['echo $((0x${a}))\n', 'echo $((8#$(b)))\n']) assert.equal(await read(src, (root) => root.hasError), true, src);
    for (const src of ['echo $((8#$a))\n', 'echo $((16#${a}))\n']) assert.equal(await read(src, (root) => root.hasError), false, src);
  });

  // The table "What a rule meets in the tree": what stands there, and what no longer does.
  const NAMES = [
    ['a=1\n', ['command', 'variable_assignment'], []],
    ['[ -f x ]\n', ['command'], ['test_command']],
    ['[[ -f x && a == b && c =~ d ]]\n', ['test_command', 'logical_test', 'unary_test', 'binary_test', 'regex_test'], ['unary_expression', 'binary_expression']],
    ['((a++))\n', ['arithmetic_command'], ['compound_statement']],
    ['time a\n', ['timed_command'], []],
    ['coproc a\n', ['coproc_command'], []],
    ['unset a\n', ['command'], ['unset_command']],
    ['a {1..3} {b,c} 1\n', ['word'], ['brace_expression', 'concatenation', 'number']],
    ['a >f\n', ['command', 'file_redirect'], ['redirected_statement']],
    ['for i in a; do b; done >f\n', ['redirected_statement'], []],
    ['a $1 $"b"\n', ['special_variable_name', 'translated_string'], ['variable_name']],
  ];
  for (const [src, there, gone] of NAMES) {
    it(`gives ${JSON.stringify(src)} the names the page of shell scripts lists`, async () => {
      await read(src, (root) => {
        assert.equal(root.hasError, false);
        for (const type of there) assert.ok(root.descendantsOfType(type).length > 0, `${type} in ${root}`);
        for (const type of gone) assert.equal(root.descendantsOfType(type).length, 0, `${type} in ${root}`);
      });
    });
  }

  it('puts the text of a here-document beside its command, and a case pattern in the field pattern', async () => {
    await read('a <<E\nx\nE\n', (root) => assert.deepEqual(root.namedChildren.map((node) => node.type), ['command', 'heredoc_body']));
    await read('case $x in a) b;; esac\n', (root) => assert.equal(root.descendantsOfType('case_item')[0].childForFieldName('pattern').text, 'a'));
  });

  it('reads the commands of a bats test on the level of the file, and those of a test on one line as its arguments', async () => {
    assert.deepEqual(await read('@test "x" {\n  load a\n}\n', commands, 'a.bats'), ['@test', 'load', '}']);
    assert.deepEqual(await read('@test "x" { load a; }\n', commands, 'a.bats'), ['@test', '}']);
  });

  for (const run of [')', '|']) {
    it(`reads 16 KB of ${run} to an error`, async () => {
      assert.equal(await read(run.repeat(16384), (root) => root.hasError), true);
    });
  }
});

describe('failure isolation', () => {
  it('a parse that traps the grammar scanner fails only on that parser: the file is retried on a fresh one, the poisoned parser leaves the cache, the next file parses', async () => {
    // A grammar's external scanner can trap on one pathological input (tree-sitter-ruby on a 256+ character heredoc delimiter did), and the trap leaves that parser unusable: every later parse on it throws. The pinned Ruby grammar no longer traps, so the trap is simulated: the first parser the runtime makes throws on every parse.
    let made = 0;
    let poisoned;
    const PoisonParser = new Proxy(TreeSitter.Parser, {
      construct(target, args) {
        const p = Reflect.construct(target, args);
        if (made++ === 0) {
          poisoned = p;
          p.parse = () => { throw new Error('RuntimeError: unreachable (scanner trap)'); };
        }
        return p;
      },
    });
    const h = createParserHost({ runtime: { Parser: PoisonParser, Language: TreeSitter.Language }, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    assert.equal(await h.withParsedFile('bad.rb', 'x = 1\n', (tree) => tree.rootNode.type), 'program', 'the trapped file is retried on a fresh parser');
    assert.ok(poisoned, 'the first parser was the poisoned one');
    assert.notEqual(h.loadedParserFor('.rb'), poisoned, 'the poisoned parser left the cache');
    await h.withParsedFile('next.rb', 'y = Flag', (tree) => {
      assert.equal(tree.rootNode.type, 'program');
      assert.equal(tree.rootNode.text, 'y = Flag');
    });
    const outcomes = await Promise.all(['a = One', 'b = Two'].map((code, i) => h.withParsedFile(`f${i}.rb`, code, (tree) => tree.rootNode.type)));
    assert.deepEqual(outcomes, ['program', 'program']);
  });

  it('a failed grammar load is evicted so a later call retries', async () => {
    let failNext = true;
    const runtime = {
      Parser: TreeSitter.Parser,
      Language: {
        load: (input) => {
          if (failNext) { failNext = false; return Promise.reject(new Error('transient wasm read error')); }
          return TreeSitter.Language.load(input);
        },
      },
    };
    const h = createParserHost({ runtime, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    await assert.rejects(h.getParser('.rb'), /transient wasm read error/);
    assert.ok(await h.getParser('.rb'));
    assert.ok((await h.withParsedFile('x.rb', 'x = 1\n', (tree) => tree.rootNode.childCount)) > 0);
  });

  it('a big concurrent burst across several grammars all parse cleanly (no version-0 error)', async () => {
    const h = createParserHost({ runtime: TreeSitter, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    const samples = [['a.ts', 'const x = 1;'], ['b.py', 'x = 1\n'], ['c.go', 'package main\nfunc main() {}\n'], ['d.rs', 'fn main() {}\n'], ['e.java', 'class A {}\n']];
    const counts = await Promise.all(Array.from({ length: 40 }, (_, i) => {
      const [file, src] = samples[i % samples.length];
      return h.withParsedFile(`${i}-${file}`, src, (tree) => tree.rootNode.childCount);
    }));
    assert.equal(counts.length, 40);
    for (const c of counts) assert.ok(c > 0);
  });

  it('an extension no language owns is refused', async () => {
    await assert.rejects(host.withParsedFile('foo.swiftinterface', 'let x = 1', () => {}), /no parser for extension/);
    assert.throws(() => host.grammarWasmHash('.swiftinterface'), /no grammar for extension/);
  });
});

describe('a parse stopped by its progress callback', () => {
  // a<a, repeated is TypeScript the grammar cannot settle: its parse grows its memory about fourfold per doubling (some 450 MiB at 16 KiB), so a consumer needs a way to stop it. Each test stops it at the runtime's first progress call.
  const PATHOLOGICAL = 'a<a,'.repeat(4096);
  const NEXT = 'const b: number = 2;\n';
  // A stopped parse left on its parser resumes on that parser's next call, whatever text it is given: the next file then gets the stopped file's tree. So the next tree is compared with the one a host that never stopped gives.
  const nextIsWhole = async (h) => {
    const expected = await createParserHost({ runtime: TreeSitter, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] }).withParsedFile('next.ts', NEXT, (tree) => tree.rootNode.toString());
    assert.match(expected, /^\(program \(lexical_declaration /);
    await h.withParsedFile('next.ts', NEXT, (tree) => {
      assert.equal(tree.rootNode.toString(), expected);
      assert.equal(tree.rootNode.hasError, false);
    });
  };

  for (const call of ['withParsedFile', 'parseFile']) {
    it(`${call} rejects without a tree when the callback returns true, and the next parse on the same host is whole`, async () => {
      const h = createParserHost({ runtime: TreeSitter, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
      let progressCalls = 0;
      let fnRan = false;
      const options = { progressCallback: () => { progressCalls++; return true; } };
      const attempt = call === 'withParsedFile'
        ? h.withParsedFile('shape.ts', PATHOLOGICAL, () => { fnRan = true; }, undefined, options)
        : h.parseFile('shape.ts', PATHOLOGICAL, undefined, options);
      await assert.rejects(attempt, (error) => error.code === 'EPARSESTOPPED' && error.message.includes('shape.ts'));
      assert.equal(progressCalls, 1, 'stopped at the first call');
      assert.equal(fnRan, false, 'no tree reached fn');
      await nextIsWhole(h);
    });
  }

  it('a callback that throws stops the parse: the call rejects with what it threw, and the next parse on the same host is whole', async () => {
    const h = createParserHost({ runtime: TreeSitter, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    const thrown = new Error('budget check failed');
    await assert.rejects(h.withParsedFile('shape.ts', PATHOLOGICAL, () => {}, undefined, { progressCallback: () => { throw thrown; } }), (error) => error === thrown);
    await nextIsWhole(h);
  });

  it('a callback that never returns true lets the parse finish, and gets the runtime parse state', async () => {
    const h = createParserHost({ runtime: TreeSitter, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    const states = [];
    const text = await h.withParsedFile('a.ts', NEXT, (tree) => tree.rootNode.text, undefined, { progressCallback: (state) => { states.push(state); return false; } });
    assert.equal(text, NEXT);
    for (const state of states) assert.equal(typeof state.currentOffset, 'number');
  });

  it('options passed where the language goes are refused, not taken for a language', async () => {
    const h = createParserHost({ runtime: TreeSitter, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    const options = { progressCallback: () => true };
    await assert.rejects(h.parseFile('shape.ts', PATHOLOGICAL, options), TypeError);
    await assert.rejects(h.withParsedFile('shape.ts', PATHOLOGICAL, () => {}, options), TypeError);
    await nextIsWhole(h);
  });

  it('null where the language goes still means no language, as in 1.1, and the options after it still apply', async () => {
    const h = createParserHost({ runtime: TreeSitter, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    const tree = await h.parseFile('next.ts', NEXT, null);
    try {
      assert.equal(tree.rootNode.text, NEXT);
      assert.equal(tree.rootNode.hasError, false);
    } finally {
      tree.delete();
    }
    await assert.rejects(h.withParsedFile('shape.ts', PATHOLOGICAL, () => {}, null, { progressCallback: () => true }), (error) => error.code === 'EPARSESTOPPED');
    await nextIsWhole(h);
  });

  it('without the option no progress callback reaches the runtime; with it, one does', async () => {
    // A stub runtime records what each parse is given, so the default parse is seen to stay the runtime's plain parse.
    const seen = [];
    class StubParser {
      static init() { return Promise.resolve(); }
      setLanguage() {}
      parse(...args) { seen.push(args); return { rootNode: { type: 'program' }, delete() {} }; }
      reset() {}
      delete() {}
    }
    const h = createParserHost({ runtime: { Parser: StubParser, Language: { load: async () => ({}) } }, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    assert.equal(await h.withParsedFile('a.ts', 'x', (tree) => tree.rootNode.type), 'program');
    (await h.parseFile('b.ts', 'y')).delete();
    assert.deepEqual(seen, [['x'], ['y']], 'the runtime is called exactly as before');
    (await h.parseFile('c.ts', 'z', undefined, { progressCallback: () => false })).delete();
    assert.equal(typeof seen[2][2]?.progressCallback, 'function');
  });
});

// What a stub answers when the host probes it with an empty text, as a sound runtime would.
const probed = { delete() {} };

describe('a parse the runtime aborts', () => {
  // The runtime aborts at its 2 GiB memory limit (a C# file of `int x = f(a < b, a < b, …` at 32 KiB on web-tree-sitter 0.27.2) with a RuntimeError whose message starts `Aborted(`; afterwards the runtime is damaged for the whole process. A stub runtime aborts on every parse, so the abort is seen without spending 2 GiB.
  const abortingRuntime = (parses) => {
    class AbortingParser {
      static init() { return Promise.resolve(); }
      setLanguage() {}
      parse(content, _old, options) {
        parses.push(content);
        options?.progressCallback?.({ currentOffset: 2, hasError: false });
        throw new WebAssembly.RuntimeError('Aborted(). Build with -sASSERTIONS for more info.');
      }
      reset() {}
      delete() {}
    }
    return { Parser: AbortingParser, Language: { load: async () => ({}) } };
  };

  it('is not retried as a scanner trap: the call rejects with ERUNTIMEABORTED, and every later parse on the host rejects the same way without reaching the runtime', async () => {
    const parses = [];
    const h = createParserHost({ runtime: abortingRuntime(parses), runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    await assert.rejects(h.withParsedFile('a.cs', 'x', () => {}), (error) => error.code === 'ERUNTIMEABORTED' && error.message.includes('a.cs'));
    assert.deepEqual(parses, ['x'], 'parsed once, never retried');
    await assert.rejects(h.parseFile('b.ts', 'y'), (error) => error.code === 'ERUNTIMEABORTED');
    assert.deepEqual(parses, ['x'], 'the spent host does not reach the runtime again');
  });

  it('calls already in flight when the runtime aborts do not reach it: each rejects with ERUNTIMEABORTED naming the file that aborted', async () => {
    // The grammar load resolves after a turn of the event loop, so all five calls are waiting for their parser when the first one parses and aborts.
    const parses = [];
    class SometimesAbortingParser {
      static init() { return Promise.resolve(); }
      setLanguage() {}
      parse(content) {
        parses.push(content);
        if (content === 'abort') throw new WebAssembly.RuntimeError('Aborted(). Build with -sASSERTIONS for more info.');
        return { rootNode: { type: 'program' }, delete() {} };
      }
      reset() {}
      delete() {}
    }
    const runtime = { Parser: SometimesAbortingParser, Language: { load: () => new Promise((resolve) => setTimeout(() => resolve({}), 5)) } };
    const h = createParserHost({ runtime, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    const files = [['a.cs', 'abort'], ['b.cs', 'one'], ['c.cs', 'two'], ['d.ts', 'three'], ['e.cs', 'four']];
    const outcomes = await Promise.allSettled(files.map(([file, content]) => h.withParsedFile(file, content, (tree) => tree.rootNode.type)));
    assert.deepEqual(parses, ['abort'], 'only the aborting parse reached the runtime');
    for (const [i, outcome] of outcomes.entries()) {
      assert.equal(outcome.status, 'rejected', `${files[i][0]} got no tree`);
      assert.equal(outcome.reason.code, 'ERUNTIMEABORTED');
      assert.match(outcome.reason.message, /while parsing a\.cs/);
    }
    await assert.rejects(h.parseFile('f.cs', 'five'), (error) => error.code === 'ERUNTIMEABORTED' && /while parsing a\.cs/.test(error.message));
    assert.deepEqual(parses, ['abort']);
  });

  it('an abort on the retry after a scanner trap is caught the same way', async () => {
    const parses = [];
    class TrapThenAbortParser {
      static init() { return Promise.resolve(); }
      setLanguage() {}
      parse(content) {
        if (content === '') return probed;
        parses.push(content);
        throw new WebAssembly.RuntimeError(parses.length === 1 ? 'unreachable' : 'Aborted(). Build with -sASSERTIONS for more info.');
      }
      reset() {}
      delete() {}
    }
    const h = createParserHost({ runtime: { Parser: TrapThenAbortParser, Language: { load: async () => ({}) } }, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    await assert.rejects(h.parseFile('a.rb', 'x'), (error) => error.code === 'ERUNTIMEABORTED' && /while parsing a\.rb/.test(error.message));
    assert.deepEqual(parses, ['x', 'x'], 'the trap was retried once, and the retry aborted');
    await assert.rejects(h.parseFile('b.rb', 'y'), (error) => error.code === 'ERUNTIMEABORTED');
    assert.deepEqual(parses, ['x', 'x'], 'the spent host does not reach the runtime again');
  });

  // A stub runtime that logs every call made into it, and after an abort fails as the damaged runtime does ('table index is out of bounds'). Grammars other than C# and Ruby load after a timer, so a call can be waiting for its grammar when another call aborts.
  const loggingRuntime = (events) => {
    let aborted = false;
    let trapped = false;
    const damaged = () => new WebAssembly.RuntimeError('table index is out of bounds');
    class LoggingParser {
      static init() { return Promise.resolve(); }
      constructor() {
        events.push('new Parser');
        if (aborted) throw damaged();
      }
      setLanguage() {}
      parse(content) {
        if (content === '') return probed;
        events.push(`parse ${content}`);
        if (content === 'abort') {
          aborted = true;
          events.push('ABORT');
          throw new WebAssembly.RuntimeError('Aborted(). Build with -sASSERTIONS for more info.');
        }
        if (content === 'trap' && !trapped) {
          trapped = true;
          throw new WebAssembly.RuntimeError('unreachable');
        }
        return { rootNode: { type: 'program' }, delete() {} };
      }
      reset() {}
      delete() {}
    }
    const load = (input) => {
      const name = path.basename(String(input));
      events.push(`load ${name}`);
      if (/c_sharp|ruby/.test(name)) return Promise.resolve({});
      return new Promise((resolve, reject) => setTimeout(() => (aborted && /python/.test(name) ? reject(damaged()) : resolve({})), 5));
    };
    return { Parser: LoggingParser, Language: { load } };
  };
  const after = (events, mark) => events.slice(events.indexOf(mark) + 1);

  it('a call in flight when another call aborts makes no parser on the runtime and rejects with ERUNTIMEABORTED naming the file that aborted', async () => {
    const events = [];
    const h = createParserHost({ runtime: loggingRuntime(events), runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    await h.getParser('.cs');
    const files = [['a.cs', 'abort'], ['c.cs', 'four'], ['b.ts', 'one'], ['d.py', 'two'], ['e.ts', 'three']];
    const outcomes = await Promise.allSettled(files.map(([file, content]) => h.withParsedFile(file, content, (tree) => tree.rootNode.type)));
    assert.ok(events.includes('ABORT'));
    assert.deepEqual(after(events, 'ABORT'), [], 'nothing reached the runtime after the abort');
    for (const [i, outcome] of outcomes.entries()) {
      assert.equal(outcome.status, 'rejected', `${files[i][0]} got no tree`);
      assert.equal(outcome.reason.code, 'ERUNTIMEABORTED', `${files[i][0]}: ${outcome.reason.message}`);
      assert.match(outcome.reason.message, /while parsing a\.cs/);
      if (i > 0) assert.match(outcome.reason.message, new RegExp(`${files[i][0].replace('.', '\\.')} was not parsed`));
    }
  });

  it('a scanner trap is retried before any other call runs, so no abort can come between a trap and its retry', async () => {
    const events = [];
    const h = createParserHost({ runtime: loggingRuntime(events), runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    await h.getParser('.rb');
    const [trapped, aborting] = await Promise.allSettled([
      h.withParsedFile('t.rb', 'trap', (tree) => tree.rootNode.type),
      h.withParsedFile('a.rb', 'abort', (tree) => tree.rootNode.type),
    ]);
    assert.deepEqual(events.filter((e) => e.startsWith('parse') || e === 'ABORT'), ['parse trap', 'parse trap', 'parse abort', 'ABORT'], 'the retry ran before the other call parsed');
    assert.equal(trapped.reason.code, 'ERUNTIMEABORTED');
    assert.match(trapped.reason.message, /t\.rb was parsed, but its function was not called/, 'the retry gave t.rb its tree; the abort then came before its function');
    assert.equal(aborting.reason.code, 'ERUNTIMEABORTED');
  });

  it('after an abort, getParser (a held parser too), loadGrammarsFor and newParser refuse with ERUNTIMEABORTED and make no runtime call', async () => {
    const events = [];
    const h = createParserHost({ runtime: loggingRuntime(events), runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    await assert.rejects(h.parseFile('a.cs', 'abort'), (error) => error.code === 'ERUNTIMEABORTED');
    const mark = events.length;
    await assert.rejects(h.getParser('.ts'), (error) => error.code === 'ERUNTIMEABORTED' && /while parsing a\.cs/.test(error.message));
    await assert.rejects(h.getParser('.cs'), (error) => error.code === 'ERUNTIMEABORTED', 'not even the parser the host already holds');
    await assert.rejects(h.loadGrammarsFor(['.py']), (error) => error.code === 'ERUNTIMEABORTED');
    assert.throws(() => h.newParser(), (error) => error.code === 'ERUNTIMEABORTED');
    assert.deepEqual(events.slice(mark), []);
  });

  it('after an abort, loadedParserFor returns undefined, also for a parser the host held before the abort', async () => {
    const events = [];
    const h = createParserHost({ runtime: loggingRuntime(events), runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    await h.getParser('.cs');
    assert.ok(h.loadedParserFor('.cs'), 'the C# parser is held before the abort');
    await assert.rejects(h.parseFile('a.cs', 'abort'), (error) => error.code === 'ERUNTIMEABORTED');
    assert.equal(h.loadedParserFor('.cs'), undefined);
  });

  it('a trap after which the probe fails too is not retried: the call rejects with ERUNTIMEABORTED', async () => {
    const parses = [];
    class DamagedParser {
      static init() { return Promise.resolve(); }
      setLanguage() {}
      parse(content) { parses.push(content); throw new WebAssembly.RuntimeError('memory access out of bounds'); }
      reset() {}
      delete() {}
    }
    const h = createParserHost({ runtime: { Parser: DamagedParser, Language: { load: async () => ({}) } }, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    await assert.rejects(h.parseFile('a.rb', 'x'), (error) => error.code === 'ERUNTIMEABORTED' && /while parsing a\.rb \(memory access out of bounds\)/.test(error.message));
    assert.deepEqual(parses, ['x', ''], 'the file, then the probe');
    await assert.rejects(h.parseFile('b.rb', 'y'), (error) => error.code === 'ERUNTIMEABORTED');
    assert.deepEqual(parses, ['x', '']);
  });

  it('a throw that is no abort is still taken for a scanner trap: retried once on a fresh parser, and the host stays usable', async () => {
    const parses = [];
    class TrappingParser {
      static init() { return Promise.resolve(); }
      setLanguage() {}
      parse(content) { if (content === '') return probed; parses.push(content); throw new WebAssembly.RuntimeError('unreachable'); }
      reset() {}
      delete() {}
    }
    const h = createParserHost({ runtime: { Parser: TrappingParser, Language: { load: async () => ({}) } }, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    await assert.rejects(h.parseFile('a.rb', 'x'), (error) => error.message === 'unreachable' && error.code === undefined);
    assert.deepEqual(parses, ['x', 'x'], 'retried once');
    await assert.rejects(h.parseFile('b.rb', 'y'), /unreachable/);
    assert.deepEqual(parses, ['x', 'x', 'y', 'y'], 'the next call reaches the runtime');
  });

  it('with a progress callback that asks to stop, an abort still rejects with ERUNTIMEABORTED, not EPARSESTOPPED', async () => {
    const parses = [];
    const h = createParserHost({ runtime: abortingRuntime(parses), runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    await assert.rejects(h.parseFile('a.cs', 'x', undefined, { progressCallback: () => true }), (error) => error.code === 'ERUNTIMEABORTED');
    assert.deepEqual(parses, ['x']);
  });
});

// Making a parser, setting its language, freeing a tree or a parser and resetting a parser take a little of the runtime's memory too, so each can abort as a parse does. A stub runtime logs every call made into it: a parse of 'abort' aborts, `aborts` names one more call that aborts ('new Parser', 'set language', 'reset', 'parser delete' or 'tree delete'), on its `nth` time, `fails` one that throws an error that is no abort, and with `trapFirst` the first parse traps, so the host retries on a fresh parser. With `collects`, its parsers and trees register with a FinalizationRegistry and leave it on delete, as web-tree-sitter 0.27.2's do, whose callback frees them on the runtime; here it logs `finalize <what>` instead, and `witness()` registers an object nobody holds, to see that a collection ran.
const freeingRuntime = (events, { aborts, fails, nth = 1, trapFirst = false, collects = false } = {}) => {
  let parses = 0;
  let made = 0;
  const counts = new Map();
  const registry = collects ? new FinalizationRegistry((what) => events.push(`finalize ${what}`)) : undefined;
  const call = (kind, label = kind) => {
    events.push(label);
    if (kind === fails) throw new Error(`${kind} failed`);
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    if (kind === aborts && counts.get(kind) === nth) {
      events.push('ABORT');
      throw new WebAssembly.RuntimeError('Aborted(). Build with -sASSERTIONS for more info.');
    }
  };
  class FreeingParser {
    static init() { return Promise.resolve(); }
    constructor() {
      call('new Parser');
      registry?.register(this, `parser ${++made}`, this);
    }
    setLanguage() { call('set language'); }
    parse(content, _old, options) {
      if (content === '') return probed;
      events.push(`parse ${content}`);
      if (trapFirst && parses++ === 0) throw new WebAssembly.RuntimeError('unreachable');
      if (content === 'abort') {
        events.push('ABORT');
        throw new WebAssembly.RuntimeError('Aborted(). Build with -sASSERTIONS for more info.');
      }
      if (options?.progressCallback?.({ currentOffset: 2, hasError: false }) === true) return null;
      const tree = { rootNode: { type: 'program' }, delete: () => { registry?.unregister(tree); call('tree delete', `tree delete ${content}`); } };
      registry?.register(tree, `tree ${content}`, tree);
      return tree;
    }
    reset() { call('reset'); }
    delete() {
      registry?.unregister(this);
      call('parser delete');
    }
  }
  return { Parser: FreeingParser, Language: { load: async () => ({}) }, witness: () => registry?.register({}, 'witness') };
};
const hostOver = (events, script) => createParserHost({ runtime: freeingRuntime(events, script), runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
// The calls the host's probe makes after an error that is no abort.
const PROBE = ['new Parser', 'set language', 'parser delete'];
const abortError = () => new WebAssembly.RuntimeError('Aborted(). Build with -sASSERTIONS for more info.');
const after = (events, mark) => events.slice(events.indexOf(mark) + 1);

describe('freeing and resetting around a runtime abort', () => {
  const STOP = { progressCallback: () => true };
  const refusesLaterCalls = async (h, events, first) => {
    const mark = events.length;
    await assert.rejects(h.parseFile('later.cs', 'y'), (error) => error.code === 'ERUNTIMEABORTED' && error.message.includes(first));
    await assert.rejects(h.withParsedFile('later.rb', 'z', () => 'unreached'), (error) => error.code === 'ERUNTIMEABORTED');
    assert.deepEqual(events.slice(mark), [], 'a later call does not reach the runtime');
  };

  it('a tree whose delete aborts in withParsedFile: the call rejects with ERUNTIMEABORTED instead of the function\'s result, and later calls are refused without reaching the runtime', async () => {
    const events = [];
    const h = hostOver(events, { aborts: 'tree delete' });
    await assert.rejects(h.withParsedFile('a.cs', 'x', (tree) => tree.rootNode.type), (error) => error.code === 'ERUNTIMEABORTED' && /while freeing the tree of a\.cs/.test(error.message) && error.cause instanceof WebAssembly.RuntimeError);
    assert.deepEqual(after(events, 'ABORT'), []);
    await refusesLaterCalls(h, events, 'while freeing the tree of a.cs');
  });

  it('a tree held by withParsedFile when another call aborts is not freed, and the function\'s result stands', async () => {
    const events = [];
    const h = hostOver(events);
    await h.getParser('.cs');
    let release;
    let started;
    const gate = new Promise((resolve) => { release = resolve; });
    const running = new Promise((resolve) => { started = resolve; });
    const holding = h.withParsedFile('b.cs', 'one', async (tree) => { started(); await gate; return tree.rootNode.type; });
    await running;
    await assert.rejects(h.parseFile('a.cs', 'abort'), (error) => error.code === 'ERUNTIMEABORTED');
    release();
    assert.equal(await holding, 'program');
    assert.ok(events.includes('parse one'));
    assert.deepEqual(after(events, 'ABORT'), [], 'the tree of b.cs was not freed on the damaged runtime');
    await refusesLaterCalls(h, events, 'while parsing a.cs');
  });

  it('a function that was running when another call aborted, and then throws an abort of its own, is told its file was parsed', async () => {
    const events = [];
    const h = hostOver(events);
    await h.getParser('.cs');
    let release;
    let started;
    const gate = new Promise((resolve) => { release = resolve; });
    const running = new Promise((resolve) => { started = resolve; });
    const holding = h.withParsedFile('b.cs', 'one', async () => { started(); await gate; throw abortError(); });
    await running;
    await assert.rejects(h.parseFile('a.cs', 'abort'), (error) => error.code === 'ERUNTIMEABORTED');
    release();
    await assert.rejects(holding, (error) => error.code === 'ERUNTIMEABORTED' && /earlier, while parsing a\.cs, so b\.cs was parsed, but its function failed on the damaged runtime/.test(error.message));
    assert.deepEqual(after(events, 'ABORT'), [], 'the tree of b.cs was not freed on the damaged runtime');
  });

  it('an abort on the retry after a scanner trap leaves the retry parser unfreed', async () => {
    const events = [];
    const h = hostOver(events, { trapFirst: true });
    await assert.rejects(h.parseFile('a.rb', 'abort'), (error) => error.code === 'ERUNTIMEABORTED' && /while parsing a\.rb/.test(error.message));
    assert.deepEqual(events.filter((e) => e.startsWith('parse ')), ['parse abort', 'parse abort'], 'the trap was retried once, and the retry aborted');
    assert.deepEqual(after(events, 'ABORT'), []);
    await refusesLaterCalls(h, events, 'while parsing a.rb');
  });

  it('a retry parser whose delete aborts: the call rejects with ERUNTIMEABORTED, the retry\'s tree is not freed, and later calls are refused without reaching the runtime', async () => {
    const events = [];
    const h = hostOver(events, { trapFirst: true, aborts: 'parser delete', nth: 2 });
    await assert.rejects(h.parseFile('a.rb', 'x'), (error) => error.code === 'ERUNTIMEABORTED' && /while parsing a\.rb/.test(error.message) && error.cause instanceof WebAssembly.RuntimeError);
    assert.deepEqual(events.filter((e) => e.startsWith('parse ')), ['parse x', 'parse x']);
    assert.deepEqual(after(events, 'ABORT'), []);
    await refusesLaterCalls(h, events, 'while parsing a.rb');
  });

  it('a reset that aborts after a stopped parse rejects with ERUNTIMEABORTED, not EPARSESTOPPED, and later calls are refused without reaching the runtime', async () => {
    const events = [];
    const h = hostOver(events, { aborts: 'reset' });
    await assert.rejects(h.parseFile('a.cs', 'x', undefined, STOP), (error) => error.code === 'ERUNTIMEABORTED' && /while parsing a\.cs/.test(error.message));
    assert.deepEqual(after(events, 'ABORT'), []);
    await refusesLaterCalls(h, events, 'while parsing a.cs');
  });

  it('a reset that aborts on the retry parser after a scanner trap leaves that parser unfreed', async () => {
    const events = [];
    const h = hostOver(events, { trapFirst: true, aborts: 'reset' });
    await assert.rejects(h.withParsedFile('a.rb', 'x', () => 'unreached', undefined, STOP), (error) => error.code === 'ERUNTIMEABORTED' && /while parsing a\.rb/.test(error.message));
    assert.deepEqual(after(events, 'ABORT'), []);
    await refusesLaterCalls(h, events, 'while parsing a.rb');
  });

  it('a delete that throws an error that is no abort is passed through as it is, and the host stays usable', async () => {
    const events = [];
    const h = hostOver(events, { fails: 'tree delete' });
    await assert.rejects(h.withParsedFile('a.cs', 'x', (tree) => tree.rootNode.type), (error) => error.message === 'tree delete failed' && error.code === undefined);
    assert.equal(await h.parseFile('b.cs', 'y').then((tree) => tree.rootNode.type), 'program', 'the next call reaches the runtime');
    assert.deepEqual(events, ['new Parser', 'set language', 'parse x', 'tree delete x', ...PROBE, 'parse y']);
  });

  it('without an abort the host still frees the retry parser and the tree withParsedFile parsed', async () => {
    const events = [];
    const h = hostOver(events, { trapFirst: true });
    assert.equal(await h.withParsedFile('a.rb', 'x', (tree) => tree.rootNode.type), 'program');
    assert.deepEqual(events, ['new Parser', 'set language', 'parse x', ...PROBE, 'new Parser', 'set language', 'parse x', 'parser delete', 'tree delete x']);
  });

  it('a parse that aborts after another call parsed, but before that call\'s function ran: withParsedFile does not call it, rejects with ERUNTIMEABORTED and leaves the tree unfreed', async () => {
    const events = [];
    const h = hostOver(events);
    await h.getParser('.cs');
    let fnRan = false;
    const [parsed, aborting] = await Promise.allSettled([
      h.withParsedFile('b.cs', 'one', (tree) => { fnRan = true; return tree.rootNode.type; }),
      h.parseFile('a.cs', 'abort'),
    ]);
    assert.deepEqual(events.filter((e) => e.startsWith('parse ') || e === 'ABORT'), ['parse one', 'parse abort', 'ABORT'], 'b.cs parsed before a.cs aborted');
    assert.equal(aborting.reason.code, 'ERUNTIMEABORTED');
    assert.equal(fnRan, false);
    assert.equal(parsed.reason.code, 'ERUNTIMEABORTED');
    assert.match(parsed.reason.message, /earlier, while parsing a\.cs, so b\.cs was parsed, but its function was not called/);
    assert.deepEqual(after(events, 'ABORT'), []);
  });
});

describe('making a parser, and the function of withParsedFile, around a runtime abort', () => {
  // The stub runtime of the tests above, aborting where a parser is made or its language set, or in the function withParsedFile calls, which walks the tree through the runtime's allocator and may parse again.
  const refusesLaterCalls = async (h, events, first) => {
    const mark = events.length;
    await assert.rejects(h.parseFile('later.cs', 'y'), (error) => error.code === 'ERUNTIMEABORTED' && error.message.includes(`earlier, while ${first}, so later.cs was not parsed`));
    await assert.rejects(h.getParser('.rb'), (error) => error.code === 'ERUNTIMEABORTED');
    assert.throws(() => h.newParser(), (error) => error.code === 'ERUNTIMEABORTED');
    assert.deepEqual(events.slice(mark), [], 'a later call does not reach the runtime');
  };
  const recorded = (what) => (error) => error.code === 'ERUNTIMEABORTED' && error.message.includes(`aborted while ${what} (Aborted()`) && error.cause instanceof WebAssembly.RuntimeError;

  it('an init that fails with an Aborted( error, as a runtime WebAssembly file that cannot be fetched or instantiated does, is not taken for an abort: a later call retries it', async () => {
    let inits = 0;
    class FailingInitParser {
      static init() { return ++inits === 1 ? Promise.reject(new WebAssembly.RuntimeError('Aborted(both async and sync fetching of the wasm failed). Build with -sASSERTIONS for more info.')) : Promise.resolve(); }
      setLanguage() {}
      parse() { return { rootNode: { type: 'program' }, delete() {} }; }
      delete() {}
    }
    const h = createParserHost({ runtime: { Parser: FailingInitParser, Language: { load: async () => ({}) } }, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
    await assert.rejects(h.parseFile('a.cs', 'x'), (error) => error.code === undefined && error.message.startsWith('Aborted(both async'));
    assert.equal((await h.parseFile('b.cs', 'y')).rootNode.type, 'program', 'the init was retried');
    assert.equal(inits, 2);
    await assert.rejects(createParserHost({ runtime: { Parser: class extends FailingInitParser { static init() { return Promise.reject(new WebAssembly.RuntimeError('Aborted(no wasm)')); } }, Language: { load: async () => ({}) } }, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] }).getParser('.cs'), (error) => error.code === undefined && error.message === 'Aborted(no wasm)');
  });

  it('newParser that aborts throws ERUNTIMEABORTED and is recorded, so a later file is not named for it', async () => {
    const events = [];
    const h = hostOver(events, { aborts: 'new Parser', nth: 2 });
    await h.getParser('.cs');
    assert.throws(() => h.newParser(), recorded('making a new parser'));
    await refusesLaterCalls(h, events, 'making a new parser');
  });

  it('getParser that aborts making the first parser of a grammar rejects with ERUNTIMEABORTED and is recorded', async () => {
    const events = [];
    const h = hostOver(events, { aborts: 'new Parser' });
    await assert.rejects(h.getParser('.cs'), recorded('getting the parser for .cs'));
    await refusesLaterCalls(h, events, 'getting the parser for .cs');
  });

  it('a parse whose first parser aborts as it is made rejects with ERUNTIMEABORTED and is recorded', async () => {
    const events = [];
    const h = hostOver(events, { aborts: 'new Parser' });
    await assert.rejects(h.parseFile('a.cs', 'x'), recorded('parsing a.cs'));
    await refusesLaterCalls(h, events, 'parsing a.cs');
  });

  it('a parse whose parser aborts as its language is set rejects with ERUNTIMEABORTED and is recorded', async () => {
    const events = [];
    const h = hostOver(events, { aborts: 'set language' });
    await assert.rejects(h.withParsedFile('a.cs', 'x', () => 'unreached'), recorded('parsing a.cs'));
    await refusesLaterCalls(h, events, 'parsing a.cs');
  });

  it('a retry after a scanner trap whose fresh parser aborts as it is made rejects with ERUNTIMEABORTED and is recorded', async () => {
    const events = [];
    const h = hostOver(events, { trapFirst: true, aborts: 'new Parser', nth: 3 });
    await assert.rejects(h.parseFile('a.rb', 'x'), recorded('parsing a.rb'));
    assert.deepEqual(events.filter((e) => e.startsWith('parse ')), ['parse x'], 'the trap was met, and the retry aborted before it parsed');
    await refusesLaterCalls(h, events, 'parsing a.rb');
  });

  it('an abort the function of withParsedFile throws rejects with ERUNTIMEABORTED, is recorded, and the tree is not freed', async () => {
    const events = [];
    const h = hostOver(events);
    await assert.rejects(h.withParsedFile('a.cs', 'x', () => {
      events.push('ABORT');
      throw abortError();
    }), recorded('working on the tree of a.cs'));
    assert.deepEqual(after(events, 'ABORT'), [], 'the tree of a.cs was not freed');
    await refusesLaterCalls(h, events, 'working on the tree of a.cs');
  });

  it('an error the function throws that is no abort still reaches the caller as it is, and the tree is freed', async () => {
    const events = [];
    const h = hostOver(events);
    await assert.rejects(h.withParsedFile('a.cs', 'x', () => { throw new Error('the consumer failed'); }), (error) => error.message === 'the consumer failed' && error.code === undefined);
    assert.equal(events.at(-1), 'tree delete x');
    assert.equal(await h.withParsedFile('b.cs', 'y', (tree) => tree.rootNode.type), 'program');
  });
});

describe('what the host leaves after a runtime abort, and the runtime freeing on collection', () => {
  // web-tree-sitter 0.27.2 frees a parser or a tree it made once JavaScript collects it, unless it was deleted first; after an abort that free runs on the damaged runtime, outside every handler, where it can fail and end the process. So what the host leaves unfreed after an abort must stay referenced. The stub runtime of the tests above, with `collects`, logs each such free; each case below drops every reference it holds, the host's too, and forces collections until an object nobody holds was freed.
  v8.setFlagsFromString('--expose-gc');
  const gc = vm.runInNewContext('gc');
  const collect = async (runtime, events) => {
    runtime.witness();
    for (let i = 0; i < 100 && !events.includes('finalize witness'); i++) {
      gc();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    for (let i = 0; i < 3; i++) {
      gc();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    assert.ok(events.includes('finalize witness'), 'a collection ran');
  };
  const hostOn = (runtime) => createParserHost({ runtime, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] });
  const cases = [
    ['the tree withParsedFile held across another call\'s abort, the parser it cached and the parser a scanner trap dropped', { trapFirst: true }, async (h) => {
      (await h.parseFile('t.rb', 'x')).delete();
      await h.getParser('.cs');
      let release;
      let started;
      const gate = new Promise((resolve) => { release = resolve; });
      const running = new Promise((resolve) => { started = resolve; });
      const holding = h.withParsedFile('b.cs', 'one', async (tree) => { started(); await gate; return tree.rootNode.type; });
      await running;
      await assert.rejects(h.parseFile('a.cs', 'abort'), (error) => error.code === 'ERUNTIMEABORTED');
      release();
      assert.equal(await holding, 'program');
    }],
    ['the parser a scanner trap dropped and the retry parser that aborted', { trapFirst: true }, async (h) => {
      await assert.rejects(h.parseFile('a.rb', 'abort'), (error) => error.code === 'ERUNTIMEABORTED');
    }],
    ['a parser whose language could not be set', { aborts: 'set language' }, async (h) => {
      await assert.rejects(h.parseFile('a.cs', 'x'), (error) => error.code === 'ERUNTIMEABORTED');
    }],
    ['the tree of a function that aborted, and the cached parser', {}, async (h, events) => {
      await assert.rejects(h.withParsedFile('a.cs', 'x', () => { events.push('ABORT'); throw abortError(); }), (error) => error.code === 'ERUNTIMEABORTED');
    }],
  ];
  for (const [what, script, scenario] of cases) {
    it(`stays referenced once the host is gone, so the runtime frees none of it: ${what}`, async () => {
      const events = [];
      const runtime = freeingRuntime(events, { ...script, collects: true });
      await (async () => { await scenario(hostOn(runtime), events); })();
      assert.ok(events.includes('ABORT'), 'the runtime aborted');
      await collect(runtime, events);
      assert.deepEqual(after(events, 'ABORT'), ['finalize witness'], 'nothing the host left was freed by the runtime after the abort');
    });
  }

  it('stays referenced as long as the runtime, also when the host was given a subclass of the runtime\'s Parser of its own', async () => {
    const events = [];
    const runtime = freeingRuntime(events, { collects: true });
    await (async () => {
      const h = hostOn({ Parser: class extends runtime.Parser {}, Language: runtime.Language });
      await h.getParser('.cs');
      await assert.rejects(h.parseFile('a.cs', 'abort'), (error) => error.code === 'ERUNTIMEABORTED');
    })();
    await collect(runtime, events);
    assert.deepEqual(after(events, 'ABORT'), ['finalize witness']);
  });

  it('is kept no longer than its runtime: once the host and the runtime are let go, the runtime is collected with what the host kept', async () => {
    // A consumer that replaces a runtime that aborted with a fresh copy, in the same process, lets the old copy go with its memory, some 2 GiB after an abort at the limit.
    const events = [];
    let runtimeRef;
    await (async () => {
      const runtime = freeingRuntime(events, { trapFirst: true, collects: true });
      runtimeRef = new WeakRef(runtime.Parser);
      const h = hostOn(runtime);
      await h.getParser('.cs');
      await assert.rejects(h.parseFile('a.rb', 'abort'), (error) => error.code === 'ERUNTIMEABORTED');
    })();
    // deref() keeps its target alive to the end of the current job, so each collection runs in a job of its own.
    let collected = false;
    for (let i = 0; i < 100 && !collected; i++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      gc();
      await new Promise((resolve) => setTimeout(resolve, 0));
      collected = runtimeRef.deref() === undefined;
    }
    assert.ok(collected, 'the runtime was collected');
  });
});

describe('a language given to the parser is taken at its word', () => {
  // A runtime that logs every call into it: a refusal comes before the runtime is touched.
  const counting = (events) => {
    class CountingParser {
      static init() { events.push('init'); return Promise.resolve(); }
      constructor() { events.push('new Parser'); }
      setLanguage() {}
      parse(content) {
        if (content === 'abort') throw new WebAssembly.RuntimeError('Aborted(). Build with -sASSERTIONS for more info.');
        return { rootNode: { type: 'program' }, delete() {} };
      }
      reset() {}
      delete() {}
    }
    return { Parser: CountingParser, Language: { load: async (file) => { events.push(`load ${path.basename(String(file))}`); return {}; } } };
  };
  const unknown = (file, id) => (error) => error.code === 'EUNKNOWNLANGUAGE' && error.message.includes(`'${id}'`) && error.message.includes(file);
  const hostOf = (events, languages) => createParserHost({ runtime: counting(events), runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR], languages });

  for (const [id, file] of [['bahs', 'a.json'], ['bahs', 'deploy'], ['bahs', 'a.sh'], ['', 'a.json'], ['toString', 'a.json'], ['constructor', 'a.json'], ['__proto__', 'a.json'], ['JSON', 'a.json']]) {
    it(`refuses ${JSON.stringify(id)} for ${file}, before the runtime is touched`, async () => {
      const events = [];
      const h = hostOf(events);
      await assert.rejects(h.parseFile(file, '{}', id), unknown(file, id));
      await assert.rejects(h.withParsedFile(file, '{}', () => assert.fail('no tree was due'), id), unknown(file, id));
      assert.equal(h.grammarDigestForLanguage(id), undefined);
      assert.deepEqual(events, []);
    });
  }

  it('refuses an id that a table of the consumer does not hold, though the Runes table does', async () => {
    const events = [];
    const h = hostOf(events, { json: LANGUAGES.json });
    await assert.rejects(h.parseFile('a.json', '{}', 'typescript'), unknown('a.json', 'typescript'));
    assert.equal(h.grammarDigestForLanguage('typescript'), undefined);
    assert.deepEqual(events, []);
  });

  it('reads a language whose row has no endings with the grammar of the row, and gives its digest', async () => {
    const languages = { json: LANGUAGES.json, bare: { ...LANGUAGES.python, id: 'bare', extensions: [] } };
    const events = [];
    (await hostOf(events, languages).parseFile('a.json', 'x', 'bare')).delete();
    assert.deepEqual(events.filter((e) => e.startsWith('load ')), [`load ${LANGUAGES.python.wasmFile}`]);
    const h = createParserHost({ runtime: TreeSitter, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR], languages });
    assert.equal(await h.withParsedFile('deploy', 'x = 1\n', (tree) => tree.rootNode.type, 'bare'), 'module');
    assert.equal(h.grammarDigestForLanguage('bare'), createParserHost({ runtime: TreeSitter, runtimeIdentity: 'r', grammarDirs: [GRAMMAR_DIR] }).grammarDigestForLanguage('python'));
  });

  it('reads two languages of one grammar file with one load, whichever of them owns a shared ending', async () => {
    const languages = { one: { ...LANGUAGES.python, id: 'one', extensions: ['.x'] }, two: { ...LANGUAGES.python, id: 'two', extensions: [] }, other: { ...LANGUAGES.json, id: 'other', extensions: ['.x'] } };
    const events = [];
    const h = hostOf(events, languages);
    (await h.parseFile('a.x', 'x', 'one')).delete();
    (await h.parseFile('a.x', 'x', 'two')).delete();
    assert.deepEqual(events.filter((e) => e !== 'init'), [`load ${LANGUAGES.python.wasmFile}`, 'new Parser']);
  });

  for (const language of [null, undefined]) {
    it(`goes by the path when the language is ${language}`, async () => {
      const events = [];
      (await hostOf(events).parseFile('a.json', '{}', language)).delete();
      assert.deepEqual(events.filter((e) => e.startsWith('load ')), [`load ${LANGUAGES.json.wasmFile}`]);
    });
  }

  it('after an abort an unknown language rejects with ERUNTIMEABORTED like every other call', async () => {
    const h = hostOf([]);
    await assert.rejects(h.parseFile('a.json', 'abort'), (error) => error.code === 'ERUNTIMEABORTED');
    await assert.rejects(h.parseFile('b.json', '{}', 'bahs'), (error) => error.code === 'ERUNTIMEABORTED');
  });
});

describe('a crash that leaves the runtime damaged, on the real runtime', () => {
  // A damaged runtime stays damaged for its process, so each case has a process of its own.
  const inChild = (body) => {
    const script = `
      import assert from 'node:assert/strict';
      import * as TreeSitter from 'web-tree-sitter';
      import { createParserHost } from '@chrisdudek/runes/ast';
      const h = createParserHost({ runtime: TreeSitter, runtimeIdentity: 'r', grammarDirs: [${JSON.stringify(GRAMMAR_DIR)}] });
      const aborted = (error) => error.code === 'ERUNTIMEABORTED';
      const refused = async () => {
        await assert.rejects(h.parseFile('later.ts', 'const a = 1;'), aborted);
        await assert.rejects(h.withParsedFile('later.py', 'x = 1', () => 'unreached'), aborted);
        await assert.rejects(h.getParser('.ts'), aborted);
        await assert.rejects(h.loadGrammarsFor(['.go']), aborted);
        assert.throws(() => h.newParser(), aborted);
        assert.equal(h.loadedParserFor('.ts'), undefined);
      };
      const sound = async () => {
        await h.withParsedFile('next.ts', 'const a = [1];\\n'.repeat(5000), (tree) => assert.equal(tree.rootNode.hasError, false));
        const p = h.newParser();
        p.delete();
      };
      const recurse = () => recurse();
      const unfinished = '<?php\\n$a\\n' + '# a\\n'.repeat(3000);
      ${body}
      process.stdout.write('done');
    `;
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: ROOT, encoding: 'utf8', timeout: 120_000, killSignal: 'SIGKILL' });
    assert.equal(run.stdout, 'done', `${run.signal ?? run.status}: ${run.stderr.slice(-2000)}`);
  };

  it('PHP comment lines after an unfinished expression overflow the runtime: the parse rejects with ERUNTIMEABORTED and every later call is refused', () => {
    inChild(`
      await h.loadGrammarsFor(['.ts']);
      await assert.rejects(h.parseFile('a.php', unfinished), (error) => aborted(error) && error.cause instanceof WebAssembly.RuntimeError && /while parsing a\\.php/.test(error.message));
      await refused();
    `);
  });

  for (const kib of [32, 64]) {
    it(`[; repeated to ${kib} KB in a .less file: the parse rejects with ERUNTIMEABORTED and every later call is refused`, () => {
      inChild(`
        await h.loadGrammarsFor(['.ts']);
        await assert.rejects(h.parseFile('a.less', '[; '.repeat(${Math.ceil((kib * 1024) / 3)})), (error) => aborted(error) && /while parsing a\\.less/.test(error.message));
        await refused();
      `);
    });
  }

  it('a query in the function of withParsedFile that damages the runtime and throws its own QueryError: the call rejects with ERUNTIMEABORTED', () => {
    inChild(`
      await assert.rejects(h.withParsedFile('a.ts', 'x', (tree) => new TreeSitter.Query(tree.language, '(array '.repeat(200000) + ')'.repeat(200000))), (error) => aborted(error) && /while working on the tree of a\\.ts/.test(error.message));
      await refused();
    `);
  });

  it('a runtime damaged by a parse the host did not make: the next parse on the host rejects with ERUNTIMEABORTED', () => {
    inChild(`
      const php = await h.getParser('.php');
      await h.getParser('.ts');
      assert.throws(() => php.parse(unfinished), WebAssembly.RuntimeError);
      await assert.rejects(h.parseFile('b.ts', 'const a = 1;'), aborted);
      await refused();
    `);
  });

  it('what leaves the runtime sound keeps its own type, and the host goes on: a consumer\'s error, a stack overflow in JavaScript in the function, around newParser and in a progress callback, and a parse called from a full stack', () => {
    inChild(`
      const source = 'const a = [1];\\n'.repeat(5000);
      await assert.rejects(h.withParsedFile('a.ts', source, () => { throw new TypeError('mine'); }), { name: 'TypeError', message: 'mine' });
      await sound();
      await assert.rejects(h.withParsedFile('a.ts', source, recurse), RangeError);
      await sound();
      await assert.rejects(h.withParsedFile('a.ts', source, (tree) => { const walk = () => { tree.rootNode.child(0).descendantsOfType('number'); walk(); }; walk(); }), RangeError);
      await sound();
      await assert.rejects(h.parseFile('a.ts', source, undefined, { progressCallback: recurse }), RangeError);
      await sound();
      await h.getParser('.ts');
      let parsed = false;
      const descend = () => {
        try { descend(); } catch (error) {
          if (!parsed) { try { h.loadedParserFor('.ts').parse(source).delete(); parsed = true; } catch {} }
          throw error;
        }
      };
      assert.throws(descend, RangeError);
      await sound();
    `);
  });
});

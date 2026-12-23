// The views of the scripts and styles inside a page, and the finder of its elements. Which script runs and which style applies was asked of Chromium.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { embeddedViews, sfcScriptView } from '@chrisdudek/runes/relations';
import { findElements } from '../../dist/relations/embedded-views.mjs';
import { insideParts, templateParts } from '../../dist/relations/extractors/html-templates.mjs';
import { listCases, loadCaseDoc } from './reference-case-runner.mjs';
import { withParsedFiles } from '../helpers/tree-sitter.mjs';
import { withinTextSteps } from '../helpers/work.mjs';

const views = (content, path = 'r/index.html') => embeddedViews(path, content);
// Each line of a view that holds anything, with its number.
const lines = (view) => view.content.split(/\r\n|\r|\n/).map((line, i) => (line.trim() === '' ? '' : `${i + 1}|${line.trim()}`)).filter(Boolean);
const bodies = (content) => views(content).map((view) => [view.language, ...lines(view)]);
const marked = (content) => views(content).flatMap((view) => view.content.match(/\b[js]\d\b/g) ?? []);

const PAGE = `<!doctype html>
<script>j1()</script>
<script type="module">import "./a.js";</script>
<script type="importmap">{"imports":{}}</script>
<script type="text/template"><p></p></script>
<style>a{}</style>
<style type="text/css" media="print">b{}</style>
<p style="background: url(a.png)">x</p>
<div style='color: red'></div>
<p style=background:url(b.png)></p>`;

test('a page gives a view for each script that runs, each style, and one for its style attributes, last', () => {
  const all = views(PAGE);
  assert.deepEqual(all.map((view) => [view.language, view.parsePath, ...lines(view)]), [
    ['javascript', 'r/index.html.js', '2|j1()'],
    ['javascript', 'r/index.html.js', '3|import "./a.js";'],
    ['css', 'r/index.html.css', '6|a{}'],
    ['css', 'r/index.html.css', '7|b{}'],
    ['css', 'r/index.html.css', '8|a{background: url(a.png)}', '9|a{color: red}', '10|a{background:url(b.png)}'],
  ]);
  for (const view of all) assert.equal(view.content.length, PAGE.length);
  assert.equal(views(PAGE, 'r/OLD.HTM').length, 5);
  assert.equal(sfcScriptView('r/index.html', PAGE), null);
});

test('a page whose style attributes load nothing has no view of them', () => {
  assert.deepEqual(views('<p style="color: red">x</p>'), []);
  for (const value of ['a:url(x.png)', 'a:src("x.png")', 'a:image-set("x.png" 1x)', 'A:URL(x.png)']) assert.equal(views(`<p style='${value}'>`).length, 1, value);
});

test('the lines of a view are the page\'s own, with LF, CRLF and a lone CR', () => {
  for (const end of ['\n', '\r\n', '\r']) {
    const content = ['<p>', '<script>', 'j1();', '</script>', '<style>', 'a{}', '</style>', '<p style="', 'b:url(x)">', '<i style=c:url(y)', 'd>'].join(end);
    assert.deepEqual(views(content).map(lines), [['3|j1();'], ['6|a{}'], ['8|a{', '9|b:url(x)}', '10|a{c:url(y)', '11|}']], JSON.stringify(end));
    for (const view of views(content)) assert.equal(view.content.split(/\r\n|\r|\n/).length, content.split(/\r\n|\r|\n/).length);
  }
});

test('the references of a style attribute are read, and each address keeps its place', () => {
  const place = (content, address) => {
    const [view] = views(content);
    return [view.content.indexOf(address), content.indexOf(address)];
  };
  for (const content of [
    '<p style="background:url(&quot;../b/x.png&quot;)">',
    "<p style='background:url(&#39;../b/x.png&#x27;)'>",
    '<p style=background:url(../b/x.png)>',
    '<p style="a: b;\nbackground:url(\n../b/x.png)">',
    '<p style="content: &quot;&apos;&quot;; background:\nurl(../b/x.png)">',
  ]) {
    const [inView, inPage] = place(content, '../b/x.png');
    assert.equal(inView, inPage, content);
  }
  assert.match(views('<p style="background:url(&quot;../b/x.png&quot;)">')[0].content, /url\( +"\.\.\/b\/x\.png" +\)/);
  assert.match(views('<p style="a:url(x.png?a=1&amp;b=2)">')[0].content, /url\(x\.png\?a=1&b=2\) +\}/);
});

test('a style attribute that a browser would not read as written, or that would take the next with it, is left out', () => {
  const next = '<p style="b:url(y)">';
  for (const value of ['a:url(x&copy;.png)', "a:'x", 'a:url(x', 'a:url(x) /*', 'a:url(x)}', '{a:url(x)}', '@import "x.css"; a:url(x)', 'a:url(x))', 'a:url(x\\', 'a:url(x) /*/', 'a:url(x) */', 'a:url(x)[', 'a:url(x)([)]', 'a:url(x/*b*/c)', 'a:url({{b}}/x)', "a:url('{{b}}/x')", 'w:{{w;a:url(x)', 'w:${w};a:url(x)', 'a:url(x) /* {{b}} */']) {
    const all = views(`<p style="${value.replaceAll('"', '&quot;')}">${next}`);
    assert.deepEqual(all.map(lines), [['1|a{b:url(y)}']], value);
  }
  assert.equal(views('<p style="a:\';\'; b:url(x) /* ) */">').length, 1);
  assert.deepEqual(views('<p style="a:url(x)" style="a:url(z)">').map(lines), [['1|a{a:url(x)}']]);
});

test('a comment or braces of a template between the values of a style attribute read as spaces', () => {
  for (const [value, expected] of [
    ['width:{{w}}px; background:url(x.png)', 'width:     px; background:url(x.png)'],
    ['{% if a %}b:url(x.png){% endif %}', '          b:url(x.png)           '],
    ['{# a:url(y) #}b:url(x.png);{{ c }}', '              b:url(x.png);       '],
    ['a:url(x@2x.png)', 'a:url(x@2x.png)'],
    ['a:url(x[1].png) [b]', 'a:url(x[1].png) [b]'],
    ['a:url(x) /*/ */', 'a:url(x) /*/ */'],
  ]) assert.equal(views(`<p style="${value}">`)[0]?.content, `        a{${expected}} `, value);
  assert.deepEqual(views('<p style="a:{{\nw\n}};b:url(x)">').map(lines), [['1|a{a:', '3|;b:url(x)}']]);
});

test('a style attribute inside a comment or the braces of a template is none, and the next one counts', () => {
  assert.deepEqual(views('<p {# style="a:url(x)" #}>'), []);
  assert.deepEqual(views('<p {# style="a:url(x)" #} style="b:url(y)" style="c:url(z)">').map(lines), [['1|a{b:url(y)}']]);
  assert.deepEqual(views('<p {{ a }} style=b:url(y)>').map(lines), [['1|a{b:url(y)}']]);
});

const SCRIPTS = {
  run: ['', ' type=""', ' type', ' type="module"', ' type="MODULE"', ' type=" text/javascript "', ' type="TEXT/JavaScript"', ' type="application/x-ecmascript"', ' type="text/javascript1.5"', ' language="JavaScript"', ' language=""', ' type="text/javascript" language="vbscript"', ' type="module" nomodule', ' for="window" event="onload"'],
  data: [' type=" "', ' type=" module "', ' type="importmap"', ' type="text/babel"', ' type="application/json"', ' type="speculationrules"', ' type="text/template"', ' type="text/javascript; charset=utf-8"', ' language="vbscript"', ' language=" javascript"', ' type="text&#47;javascript"', ' type="modul&#101;"', ' type="text/plain" type="module"', ' src="x.js"', ' src=""', ' src', ' nomodule', ' for="x" event="onclick"'],
};

test('a script gives a view when it runs and has no src', () => {
  for (const attributes of SCRIPTS.run) assert.deepEqual(marked(`<script${attributes}>j1</script>`), ['j1'], attributes);
  for (const attributes of SCRIPTS.data) assert.deepEqual(views(`<script${attributes}>j1</script>`), [], attributes);
});

test('a style gives a view when it has no type or text/css', () => {
  for (const attributes of ['', ' type="text/css"', ' type="TEXT/CSS"', ' type=""', ' type', ' media="print"', ' disabled', ' lang="scss"']) assert.deepEqual(views(`<style${attributes}>s1</style>`).map((view) => view.language), ['css'], attributes);
  for (const attributes of [' type=" "', ' type=" text/css "', ' type="text/css; charset=utf-8"', ' type="text/less"', ' type="text&#47;css"']) assert.deepEqual(views(`<style${attributes}>s1</style>`), [], attributes);
});

test('the elements of a page are found as a tokenizer finds them', () => {
  const S = '<script>j1</script>';
  for (const [content, expected] of [
    [`<!--${S}--><script>j2</script>`, ['j2']], [`<!-->${S}`, ['j1']], [`<!--->${S}`, ['j1']], [`<!--a--!>${S}`, ['j1']], [`<!--${S}`, []], [`<!a ${S}`, []], [`<?a ${S}`, []], [`</ ${S}>`, []], [`<![CDATA[${S}]]>`, []], [`<svg><![CDATA[${S}]]></svg>`, []],
    [`<p title='${S}'>`, []], [`<p a"b=c>${S}`, ['j1']], [`<p a"b=">"${S}`, []], [`<p ="x>y">${S}`, ['j1']],
    [`<textarea>${S}</textarea>`, []], [`<title>${S}</title>`, []], [`<iframe />${S}`, []], [`<xmp>${S}</xmp>`, []], [`<noembed>${S}</noembed>`, []], [`<noframes>${S}</noframes>`, []], [`<plaintext>${S}`, []],
    [`<script/>j1</script>`, ['j1']], [`a < script>j1</script>`, []], [`<1>${S}`, ['j1']], [`<<script>j1</script>`, ['j1']],
    [`<script>var a="</script><script>j1</script>`, ['j1']], [`<script>j1;"</scripting>";j2</script>`, ['j1', 'j2']], [`<script>j1</script/><script>j2</script>`, ['j1', 'j2']], [`<script>j1</script a="b>c"><script>j2</script>`, ['j1', 'j2']],
    [`<script><!--\n'</script>';<script>j2</script>`, ['j2']], [`<script><!--\n'<script></script>';j1\n--></script>`, ['j1']], [`<script><!--\n'<script>'\n</script><script>j2</script>-->`, []], [`<script><!-->'<script>';j1</script><script>j2</script>`, ['j1', 'j2']], [`<script><!--\n'<script>' -->\nj1</script><script>j2</script>`, ['j1', 'j2']],
    [`<style>/* </style> */s1</style>`, []], [`<style><!--<script>--></style>${S}`, ['j1']],
    [`<script>j1`, []], [`<style>s1`, ['s1']], [`<script a="x`, []], [`<script>j1</script`, []], [`<script>j1</script `, []], [`<script>j1</script a="`, []], [`<style>s1</style `, ['s1']],
    [`<template>${S}<style>s1</style></template><script>j2</script>`, ['s1', 'j2']], [`<template><template></template>${S}</template>`, []], [`<noscript>${S}<style>s1</style></noscript><script>j2</script>`, ['s1', 'j2']],
    [`<svg>${S}</svg>`, ['j1']], [`<svg><script src="x.js">j1</script></svg>`, ['j1']], [`<svg><script href="x.js">j1</script></svg>`, []], [`<svg><script xlink:href="x.js">j1</script></svg>`, []], [`<svg><script/></svg>${S}`, ['j1']], [`<svg/><script><!--</script><script>j2</script>`, ['j2']],
    [`<svg><style><![CDATA[s1]]></style></svg>`, ['s1']], [`<svg><style>s1<!-- </style> --></style></svg>`, []], [`<svg><script>a(&apos;j1&apos;)</script></svg>`, []], [`<svg><script><g></g>j1</script></svg>`, []], [`<svg><foreignObject><textarea>${S}</textarea></foreignObject></svg>`, []], [`<svg><p><textarea>${S}</textarea>`, []], [`<svg><title><script>j1</script></title></svg>`, ['j1']],
    [`<div><svg></div><script>1<a;j1</script>`, ['j1']], [`<svg><foreignObject><div></svg><script>1<a;j1</script>`, ['j1']], [`<svg></body><script>1<a;j1</script>`, []], [`<svg a=b/><script>1<a;j1</script>`, []], [`<svg a="b"/><script>1<a;j1</script>`, ['j1']],
    [`<div><template></div>${S}</template><script>j2</script>`, ['j2']], [`<div><noscript></div>${S}</noscript><script>j2</script>`, ['j2']], [`<template><svg><template></template>${S}</svg></template>`, []], [`<select><style>s1</style></select>`, ['s1']],
  ]) assert.deepEqual(marked(content), expected, content);
});

test('a script or a style inside a comment or the braces of a template gives no view, and html-templates.mts says the same', () => {
  const texts = ['<script>j1</script>', '<style>s1</style>'].flatMap((element) => [
    `{# ${element} #}`, `{% comment %}${element}{% endcomment %}`, `{{ '${element}' }}`, `{{/* ${element} */}}`, `{{!-- ${element} --}}`, `<%-- ${element} --%>`, `<#-- ${element} -->`, `<% ${element} %>`, `<?php echo '${element}' ?>`, `{* ${element} *}`, `@* ${element} *@`, `#* ${element} *#`, `{%- comment -%}${element}{%- endcomment -%}`,
    `{{ a ${element}`, `{# ${element}`, `{% if a %}${element}{% endif %}`, `<script>if (a) {{ b() }</script> {{ c }} ${element}`, `<script>x = "{{"</script>{{ y }}${element}`, `{{ a {{ b }} ${element} }}`, `{{ "}}" }} ${element}`, `<p>{#</p>${element}<p>#}</p>`,
  ]);
  for (const text of texts) {
    const hidden = insideParts(templateParts(text), text.lastIndexOf(text.includes('j1') ? '<script' : '<style'));
    assert.equal(marked(text).length === 0, hidden, text);
    assert.equal(findElements(text, 'page').some((element) => text.slice(element.contentStart, element.contentEnd).match(/^[js]1/)), !hidden, text);
  }
});

test('findElements gives the scripts, the styles and the bases that count, names in lower case, values as written', () => {
  const content = '<BASE Href="a&amp;b/" HREF=c><base href=d><Script Type=Module SRC=x.js></Script><style>s</style><p style=a>';
  const found = findElements(content, 'page');
  assert.deepEqual(found.map((e) => [e.name, [...e.attributes], e.startIndex, content.slice(e.contentStart, e.contentEnd)]), [
    ['base', [['href', 'a&amp;b/']], 0, ''],
    ['base', [['href', 'd']], content.indexOf('<base href=d'), ''],
    ['script', [['type', 'Module'], ['src', 'x.js']], content.indexOf('<Script'), ''],
    ['style', [], content.indexOf('<style'), 's'],
  ]);
  for (const hidden of ['<template><base href=c/></template>', '<noscript><base href=c/></noscript>', '<svg><base href=c/></svg>', '<math><base href=c/></math>', '<!--<base href=c/>-->', '{# <base href=c/> #}', '<template><script></script></template>', '<noscript><script></script></noscript>']) assert.deepEqual(findElements(hidden, 'page'), [], hidden);
});

test('the tree and the finder find the same scripts, styles and bases in every page of the cases', async () => {
  const pages = listCases().flatMap((c) => loadCaseDoc(c.id, c.mdPath).files).filter((f) => /\.html?$/.test(f.path));
  assert.ok(pages.length > 90);
  await withParsedFiles(pages.map((f) => ({ path: f.path, code: f.code, language: 'html' })), (parsed) => {
    for (const [i, file] of parsed.entries()) {
      const { code, path } = pages[i];
      const parts = templateParts(code);
      const tree = file.tree.rootNode.descendantsOfType(['start_tag', 'self_closing_tag', 'void_element'])
        .filter((tag) => ['script', 'style', 'base'].includes(tag.namedChildren[0]?.text.toLowerCase()) && !insideParts(parts, tag.startIndex))
        .map((tag) => [tag.namedChildren[0].text.toLowerCase(), tag.startIndex]);
      // What the finder leaves out on purpose: a script or a base that a browser never runs or counts.
      const open = (names, at) => new RegExp(`<(${names})\\b(?![\\s\\S]*</\\1>)`, 'i').test(code.slice(0, at));
      const dead = (name, at) => name !== 'style' && (open('template|noscript', at) || (name === 'base' && open('svg|math', at)) || (name === 'script' && open('math', at)));
      const found = findElements(code, 'page').map((e) => [e.name, e.startIndex]);
      assert.deepEqual(found, tree.filter(([name, at]) => !dead(name, at)), `${path}: ${code}`);
    }
  });
});

test('a page of 1 MB, 5 000 scripts and 100 000 `<` are read in linear time', () => {
  const run = (content) => withinTextSteps(20 * content.length + 1000, () => findElements(content, 'page'));
  const piece = '<div a="1"><!-- c --><br></div><svg><g/></svg>{{ x }}<style></style><template></template>';
  assert.ok(run(piece.repeat(Math.ceil(1e6 / piece.length))).value.length > 1000);
  assert.equal(run('<script></script>'.repeat(5000)).value.length, 5000);
  for (const [unit, head = ''] of [['<'], ['< '], ['<a '], ['<!'], ['<!-'], ['<?'], ['</'], ['</a '], ['{{'], ['{#'], ['{%'], ['<%'], ['<!--', '<script>'], ['<script>', '<script><!--'], ['</scrip', '<script>'], ['</style', '<style>'], ['a=" '], ['<svg>'], ['<template>'], ['</p>', '<svg>'], ['<script>', '<svg>'], ['<style>', '<svg>'], ['<style><![CDATA[]]>', '<svg>'], ['<div>'], ['{{ a }} style="{{ b }}" ', '<p '], ['<![CDATA[', '<svg>']]) run(head + unit.repeat(100000));
  for (const content of ['<script>j</script>'.repeat(5000), `<p ${'style="a:url(x)" b '.repeat(2000)}>`, '<p style="a:url(x)">'.repeat(5000)]) withinTextSteps(40 * content.length * (content.startsWith('<script') ? 2 : 1), () => embeddedViews('r/index.html', content));
});

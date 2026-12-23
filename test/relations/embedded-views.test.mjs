// The views of a component, and the finder of its elements.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embeddedViews, sfcScriptView } from '@chrisdudek/runes/relations';
import { findElements } from '../../dist/relations/embedded-views.mjs';
import { assertLinear, counted, SMALL, withinTextSteps } from '../helpers/work.mjs';

const STYLE = '<style>@import "./a.css";</style>';
const views = (content, path = 'r/Card.vue') => embeddedViews(path, content);
// Each line of a view that holds anything, with its number.
const lines = (view) => view.content.split(/\r\n|\r|\n/).map((line, i) => (line.trim() === '' ? '' : `${i + 1}|${line.trim()}`)).filter(Boolean);
const styles = (content, path) => views(content, path).filter((v) => v.parsePath.endsWith('ss')).map((v) => [v.language, ...lines(v)]);

test('the script view comes first and each style after it, every line where it was', () => {
  const content = '<template><p/></template>\r\n<style lang="scss">\r\n@use "./a";\r\n</style>\r\n<script setup lang="ts">\r\nimport "./b";\r\n</script>\r\n<style scoped>\r\n@import "./c.css";\r\n</style>\r\n';
  const all = views(content);
  assert.deepEqual(all.map((v) => [v.language, v.parsePath, ...lines(v)]), [
    ['typescript', 'r/Card.vue.ts', '6|import "./b";'],
    ['scss', 'r/Card.vue.scss', '3|@use "./a";'],
    ['css', 'r/Card.vue.css', '9|@import "./c.css";'],
  ]);
  assert.deepEqual(all[0], sfcScriptView('r/Card.vue', content));
  for (const v of all) assert.equal(v.content.length, content.length);
});

test('a lone CR ends a line of a style view', () => {
  assert.deepEqual(styles('<p>\r</p>\r<style>\r@import "./a.css";\r</style>\r'), [['css', '4|@import "./a.css";']]);
});

test('a file that is no component has no view', () => {
  assert.deepEqual(views(STYLE, 'r/page.ts'), []);
});

test('only css, postcss, scss, less and no lang give a view', () => {
  for (const [lang, language] of [['css', 'css'], ['postcss', 'css'], ['scss', 'scss'], ['less', 'less']]) assert.deepEqual(views(`<style lang="${lang}">a{}</style>`).map((v) => v.language), [language]);
  for (const attributes of ['lang="stylus"', 'lang="sass"', 'lang="SCSS"', 'lang="Less"', 'lang=""', 'lang', 'lang="stylus" lang="less"']) assert.deepEqual(views(`<style ${attributes}>a{}</style>`), [], attributes);
  for (const attributes of ['type="text/less"', 'lang="less" type="text/less"']) assert.deepEqual(views(`<style ${attributes}>a{}</style>`, 'r/Card.svelte'), [], attributes);
});

test('a src with nothing inside stands for its stylesheet', () => {
  assert.deepEqual(styles('<style lang="scss" src="./a.scss"></style>'), [['css', '1|@import "./a.scss";']]);
  assert.deepEqual(styles('<style src="./a.css" scoped />\n<style>b{}</style>'), [['css', '1|@import "./a.css";'], ['css', '2|b{}']]);
  assert.deepEqual(styles('<style lang="less" src="./a.less"></style>'), [['css', '1|@import "./a.less";']]);
  for (const element of ['<style lang="less" src="./a.less">a{}</style>', '<style lang="less" src="./a"></style>', '<style lang="stylus" src="./a.less"></style>', '<style src="./a.css">a{}</style>', '<style src="@/a.css"></style>', '<style src="a.css"></style>', '<style\n src="./a.css"></style>', '<style src="./a"></style>', '<style src="./theme/"></style>', '<style src="./a.ts"></style>']) assert.deepEqual(views(element), [], element);
});

test('a style that is not the component\'s own gives no view', () => {
  for (const [content, path] of [
    [`<!--\n${STYLE}\n-->`],
    [`<template>\n${STYLE}\n</template>`],
    [`<template><template #a></template>${STYLE}</template>`],
    [`<docs>a <div> ${STYLE}</docs>`],
    [`<svelte:head>${STYLE}</svelte:head>`, 'r/Card.svelte'],
    [`<div>${STYLE}</div>`, 'r/Card.svelte'],
    [`{#if a}${STYLE}{/if}`, 'r/Card.svelte'],
    [`{@html '<style>a{}</style>'}`, 'r/Card.svelte'],
    ['<Style>@import "./a.css";</Style>', 'r/Card.svelte'],
    ['<style>\n@import "./a.css";'],
    [`<template>{{ '</template>' }}${STYLE}</template>`],
    [`{ #if a}${STYLE}{/if}`, 'r/Card.svelte'],
  ]) assert.deepEqual(styles(content, path), [], content);
  assert.deepEqual(styles(`<script>const s = '<style>a{}</style>';</script>`), []);
});

test('a style after the template, a self-closing template or a block is the component\'s own', () => {
  for (const [content, path] of [[`<template><br><img></template>${STYLE}`], [`<template />${STYLE}`], [`{#if a}<p>x</p>{/if}${STYLE}`, 'r/Card.svelte']]) assert.equal(styles(content, path).length, 1, content);
});

test('text that only looks like markup hides no style after it', () => {
  for (const content of [
    '<template><textarea v-model="a" /><Textarea /><Title /><iframe src="a" /></template>',
    `<template>{{ '<script>' }}{{ '<!--' }}{{ a <b }}<p a="<script>" :b="c > '<style>'" /></template>`,
    '<template lang="pug">\np a <b\n| <textarea> <div>\n</template>',
    '<docs>\nWrite `<script setup>`, `<!--` or `<textarea>`.\n</docs>',
    '<i18n>{ "a": "<b>x</b> <br" }</i18n>',
    '<script src="./a.ts" />',
    '<script setup lang="ts" generic="T extends Record<string, X>">\nlet a = "<style>";\n</script>',
  ]) assert.deepEqual(styles(`${content}\n${STYLE}`).map((v) => v[1].replace(/^\d+/, '')), ['|@import "./a.css";'], content);
  for (const content of [
    '<textarea bind:value={a} /><Textarea /><Title /><iframe title="a" />',
    "{@html '<script>a</' + 'script>'}",
    '{@html `<style>${a ? `}` : "{"}</style>`}',
    "{/* don't */ a}<p on:click={() => {\n  // don't\n}} />",
    `{a.replace(/["'}]/g, '')}<p a="{b ? "x>" : '<p>'}"></p>`,
    '{#if a}x{ /if}',
    '{a / b}{c / d}',
  ]) assert.deepEqual(styles(`${content}\n${STYLE}`, 'r/Card.svelte').map((v) => v[1].replace(/^\d+/, '')), ['|@import "./a.css";'], content);
});

test('a style ends where a tokenizer ends it, and a script written inside one is text', () => {
  assert.deepEqual(styles('<style>\n/* </style> */\n@import "./a.css";\n</style>'), [['css', '2|/*']]);
  assert.deepEqual(styles('<style>/* <script> */ a{}</style>'), [['css', '1|/* <script> */ a{}']]);
  assert.deepEqual(styles('<style>a{content:"</styles>"}</style\n>'), [['css', '1|a{content:"</styles>"}']]);
});

test('findElements gives the scripts and the styles in the order of the text, names as written', () => {
  const content = '<script Setup lang=ts></script>\n<style scoped lang="scss" lang="css">a{}</style>';
  const found = findElements(content, 'component');
  assert.deepEqual(found.map((e) => [e.name, [...e.attributes], e.startIndex, content.slice(e.contentStart, e.contentEnd)]), [
    ['script', [['Setup', ''], ['lang', 'ts']], 0, ''],
    ['style', [['scoped', ''], ['lang', 'scss']], content.indexOf('<style'), 'a{}'],
  ]);
});

test('a component of 1 MB is read in linear time', async () => {
  const piece = '<div a="1" {b}><!-- c --><br></div>{#if a}{/if}<style src=./a.css></style><i></p>';
  const build = (size) => `<script></script>\n<template>${piece.repeat(Math.ceil(size / piece.length))}</template>\n<style>${'a{}'.repeat(size / 30)}</style><p ${' '.repeat(size / 10)}x ${'y'.repeat(size / 10)}>`;
  const run = (size) => {
    const content = build(size);
    return () => counted(() => embeddedViews('r/Card.svelte', content));
  };
  const { value } = await assertLinear(run(SMALL * 1e6), run(1e6));
  assert.equal(value.length, 2);
  // Many styles on one line: none of them reads to the end of that line.
  const many = (size) => {
    const content = '<style src=./a.css></style>'.repeat(size);
    return () => counted(() => embeddedViews('r/Card.vue', content));
  };
  const full = await assertLinear(many(4000), many(32000));
  assert.equal(full.value.length, 32000);
  // A `/` that starts no regular expression, again and again on one line.
  const slashes = (size) => {
    const content = `{${'=/[ '.repeat(size)}`;
    return () => counted(() => findElements(content, 'component', true));
  };
  await assertLinear(slashes(25000), slashes(200000));
});

test('no search of the finder reads the rest of the text again and again', () => {
  const n = 20000;
  for (const [piece, head = '', tail = ''] of [
    ['<', '<script>', '</script>'], ['<'], ['{'], ['{{'], ['<!--'], ['<style>'], ['<script>'], ['<b '], ['{#if a}'], ['{/* '], ['{"'], ['{=/[ '], ['`${', '{'], ['</style', '<style>'],
    ['<style src=./a.css></style>'], ['<docs></docs>'], ['<div></p>'], [' a="1" b=', '<style', '></style>'],
  ]) {
    const content = head + piece.repeat(n) + tail;
    for (const svelte of [false, true]) withinTextSteps(20 * content.length + 1000, () => findElements(content, 'component', svelte));
  }
});

test('a Less style is a view in Less, every line and column where it was', () => {
  const content = '<template><p/></template>\r\n<style lang="less" scoped>\r\n@import "./a";\r\n</style><style lang="less">b{c:url(d.png)}</style>\r\n';
  const all = views(content);
  assert.deepEqual(all.map((v) => [v.language, v.parsePath, ...lines(v)]), [['less', 'r/Card.vue.less', '3|@import "./a";'], ['less', 'r/Card.vue.less', '4|b{c:url(d.png)}']]);
  for (const v of all) assert.equal(v.content.length, content.length);
  assert.equal(all[1].content.indexOf('b{'), content.indexOf('b{'));
});

// The signs and tags of other tools' templates, beside the catalogue cases: what only looks like one, and that a page full of them is read in steps that grow with its length.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { runExtractor, withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { assertLinear, cpu, withinTreeSteps } from '../../helpers/work.mjs';
import { htmlExtractor } from '../../../dist/relations/extractors/html.mjs';
import { isTemplateAddress } from '../../../dist/relations/extractors/html-templates.mjs';

const uses = async (code) => (await runExtractor(htmlExtractor, 'html', '.html', code)).uses.map((u) => [u.candidates[0].specifier, u.candidates[0].callForm, u.line]);
const tags = async (code) => (await uses(code)).map(([specifier]) => specifier);

describe('HTML: the signs of other tools in an address', () => {
  const SIGNS = ['{{ x }}.png', 'a/{% static %}', '<%= x %>', '<?= $x ?>', '${x}.png', '@{/x.png}', '#{x}', '~{x}', '[[ x ]]', '%PUBLIC_URL%/x.ico', '%VITE_X%', '%ABC%', '@/x.png', '@Url.Content'];
  const NAMES = ['%CE%B1.png', '%E2%82%AC.png', '%AB%.png', 'my%20CV%20.pdf', '%20ABC%20.png', '%url%.png', 'a{b}.png', 'a}}.png', '$name.png', 'R&D.png', 'a@2x.png', '[x].png', 'a[1][2].png', '#x', '?a=<b'];
  for (const address of SIGNS) it(`${address} is a sign`, () => expect(isTemplateAddress(address)).toBe(true));
  for (const address of NAMES) it(`${address} is a name`, () => expect(isTemplateAddress(address)).toBe(false));

  it('a sign written with a character reference counts, and one after `?` or `#` too', async () => {
    expect(await uses('<img src="&#123;{x}}"><img src="a.png?v={{ v }}"><a href="{{ x }}">y</a><img src="data:{{x}}">')).toEqual([['{{x}}', 'computed', 1], ['a.png?v={{ v }}', 'computed', 1]]);
  });
});

describe('HTML: the tags of other tools that pull in a file', () => {
  it('each form of Django, Jinja, Go and Hugo, with the tag as written and its line', async () => {
    expect(await uses('{% extends "a" %}\r\n{%- include ["b", "c"] ignore missing -%}\r{%+ import "d" as d %}\n{% from "e" import f %}\n{{- partial "x" . -}}{{ template $n }}\n<!-- {{ partialCached (printf "a") . }} -->\n<p class="{{block `g` .}}">')).toEqual(
      ['{% extends "a" %}', '{%- include ["b", "c"] ignore missing -%}', '{%+ import "d" as d %}', '{% from "e" import f %}', '{{- partial "x" . -}}', '{{ template $n }}', '{{ partialCached (printf "a") . }}', '{{block `g` .}}'].map((specifier, i) => [specifier, 'computed', [1, 2, 3, 4, 5, 5, 6, 7][i]]),
    );
  });

  it('a value of the same word is no use, and neither is a tag nobody closed', async () => {
    expect(await tags('{{ block.super }} {{ template.title }} {{ partial }} {{ templates "a" }} {% included "a" %} {% load static %} {% endblock %} {# x #}')).toEqual([]);
    expect(await tags('{% include "a"')).toEqual([]);
    expect(await tags('{{ partial "a"')).toEqual([]);
    expect(await tags('{% include "a" {{ partial "b" }}')).toEqual(['{{ partial "b" }}']);
  });

  it('each attribute of Thymeleaf, its value read as written in HTML and on its own line', async () => {
    expect(await uses('<div TH:Replace="~{a :: b}"></div>\n<p th:insert="&#126;{c}" th:include=d></p>\n<i th:replace=""></i><!-- th:replace="e" --><b th:text="${f}" data-x="th:replace">th:insert="g"</b>')).toEqual([['~{a :: b}', 'computed', 1], ['~{c}', 'computed', 2], ['d', 'computed', 2]]);
  });

  it('a template that ends in the middle of a tag gives no use for that tag, and a `<` inside a tag of the template hides nothing', async () => {
    expect(await tags('<img src="x.png" {% if a %}')).toEqual([]);
    expect(await tags('{% if a <b %}<img src="x.png">')).toEqual(['x.png']);
  });

  const BIG = {
    '50 000 signs': (factor) => '<img src="{{ x }}.png"><p>{% include "a" %} {{ partial "b" . }}</p><div th:replace="c"></div>\n'.repeat(12_500 * factor),
    'tags nobody closes': (factor) => `${'{% include {{ partial "a" '.repeat(40_000 * factor)}`,
    'tags that close far away': (factor) => `${'{% include '.repeat(40_000 * factor)}${'x'.repeat(400_000 * factor)}%}${'{% from "a" %}\n'.repeat(10_000 * factor)}`,
  };
  for (const [name, page] of Object.entries(BIG)) {
    it(`a big page is read in linear time: ${name}`, async () => {
      const read = (code) => withParsedFile('x.html', code, (tree) => {
        const { value, ms } = cpu(() => withinTreeSteps(tree.rootNode, 20 * code.length, () => htmlExtractor.uses(parsedFile('x.html', code, tree, 'html'))));
        return { value: value.value, ms };
      });
      await assertLinear(() => read(page(1 / 8)), () => read(page(1)));
    });
  }
});

// The signs and tags of other tools' templates, beside the catalogue cases: what only looks like one, and that a page full of them is read in steps that grow with its length.
import { describe, it, expect } from '../../helpers/expect.mjs';
import { runExtractor, withParsedFile, parsedFile } from '../../helpers/tree-sitter.mjs';
import { assertLinear, counted, withinTextSteps, withinTreeSteps } from '../../helpers/work.mjs';
import { htmlExtractor } from '../../../dist/relations/extractors/html.mjs';
import { isTemplateAddress, templateParts, templateTagUses } from '../../../dist/relations/extractors/html-templates.mjs';

const uses = async (code) => (await runExtractor(htmlExtractor, 'html', '.html', code)).uses.map((u) => [u.candidates[0].specifier, u.candidates[0].callForm, u.line]);
const tags = async (code) => (await uses(code)).map(([specifier]) => specifier);

describe('HTML: the signs of other tools in an address', () => {
  const SIGNS = ['{{ x }}.png', 'a/{% static %}', '<%= x %>', '<?= $x ?>', '${x}.png', '@{/x.png}', '#{x}', '~{x}', '[[ x ]]', '%PUBLIC_URL%/x.ico', '%VITE_X%', '%ABC%', '%BASE_URL%favicon.ico', '%20%PUBLIC_URL%', '@/x.png', '@Url.Content'];
  const NAMES = ['%CE%B1.png', '%E2%82%AC.png', '%AB%.png', 'my%20CV%20.pdf', '%20ABC%20.png', '%url%.png', '%C3%A9ABC%20.png', '%E2%82%ACABC%20x.png', 'a{b}.png', 'a}}.png', '$name.png', 'R&D.png', 'a@2x.png', '[x].png', 'a[1][2].png', '#x', '?a=<b'];
  for (const address of SIGNS) it(`${address} is a sign`, () => expect(isTemplateAddress(address)).toBe(true));
  for (const address of NAMES) it(`${address} is a name`, () => expect(isTemplateAddress(address)).toBe(false));

  it('a sign written with a character reference counts, and one after `?` or `#` too', async () => {
    expect(await uses('<img src="&#123;{x}}"><img src="a.png?v={{ v }}"><a href="{{ x }}">y</a><img src="data:{{x}}">')).toEqual([['{{x}}', 'computed', 1], ['a.png?v={{ v }}', 'computed', 1]]);
  });
});

describe('HTML: a srcset that a template fills in', () => {
  it('gives one use on the line its value starts on, and none of its parts is read', async () => {
    expect(await uses('<img src="a.png"\n srcset="b.png 1x,\n {{ c }} 2x, d.png 3x">')).toEqual([['a.png', 'page', 1], ['b.png 1x,\n {{ c }} 2x, d.png 3x', 'computed', 2]]);
    expect(await uses('<source srcset="\r\n  {{ a, b }} 1x, c.png 2x"><img srcset=\'{% image p "w" %} 1x, b.png 2x\'>')).toEqual([['{{ a, b }} 1x, c.png 2x', 'computed', 2], ['{% image p "w" %} 1x, b.png 2x', 'computed', 2]]);
    expect(await uses('<link rel=preload imagesrcset="a.png 1x, <%= b %> 2x">')).toEqual([['a.png 1x, <%= b %> 2x', 'computed', 1]]);
  });

  it('a sign counts wherever it stands: in a descriptor, at the start of a later address, beside data, and before a quote that cuts the value', async () => {
    expect(await tags('<img srcset="a.png {{ w }}w, b.png 2x">')).toEqual(['a.png {{ w }}w, b.png 2x']);
    expect(await tags('<img srcset="a.png 1x, @/b.png 2x">')).toEqual(['a.png 1x, @/b.png 2x']);
    expect(await uses('<img srcset="data:x 1x, {{ b }} 2x">')).toEqual([['data:x 1x, {{ b }} 2x', 'computed', 1]]);
    expect(await uses('<img srcset="{% static "a.png" %} 1x, b.png 2x">')).toEqual([['{% static', 'computed', 1]]);
    expect(await uses('<img srcset="a.png 1x, b.png 2x">')).toEqual([['a.png', 'page', 1], ['b.png', 'page', 1]]);
  });
});

describe('HTML: text a template does not write as it stands', () => {
  const COMMENTS = ['{# $ #}', '{% comment %}$ {{ x }}{% endcomment %}', '{%- comment "n" -%}$ {% endcomment %}', '{{/* }} $ */}}', '{{- /* $ */ -}}', '{{!-- {{x}} $ --}}', '{{! $ }}', '{{-- $ --}}', '<%-- %> $ --%>', '<%# $ %>', '{* $ *}', '@* $ *@', '<#-- $ -->', '#* $ *#'];
  const BRACES = ['{{ \'$\' | safe }}', '{% set a = \'$\' %}', '<%= tag(\'$\') %>', '<a title="{{ T "$" }}">'];
  for (const around of [...COMMENTS, ...BRACES]) {
    it(`an element inside ${around} is not followed, and the one after it is`, async () => {
      const page = `${around.replace('$', () => '<img src=x.png>')}</a><img src="y.png">`;
      expect(await uses(page)).toEqual([['x.png', 'computed', 1], ['y.png', 'page', 1]]);
    });
  }

  it('an attribute between the marks gives way to one the page writes, and is not followed alone', async () => {
    expect(await uses('<img {{ attrs src="x.png" }} src="y.png"><img {% pic src="z.png" %}><img alt="{% trans "a src=b.png c" %}">')).toEqual([['y.png', 'page', 1], ['z.png', 'computed', 1], ['b.png', 'computed', 1]]);
  });

  it('what stands between two tags of a template is text of the page', async () => {
    expect(await uses('{% if a > b %}<img src="a.png">{% endif %}<% if (c) { %><img src="b.png"><% } %><img {{ if gt a b }}class="c"{{ end }} src="c.png">')).toEqual([['a.png', 'page', 1], ['b.png', 'page', 1], ['c.png', 'page', 1]]);
  });

  it('the line of an address is right on LF, CRLF and lone CR alike', async () => {
    for (const eol of ['\n', '\r\n', '\r']) {
      const page = ['{# a', '<img src="b.png"> #}', '<img', ' srcset="', '  {{ c }} 1x, d.png 2x">', '{{ with', ' partial "e" . }}', '<img src="f.png">'].join(eol);
      expect((await uses(page)).map(([, form, line]) => [form, line])).toEqual([['computed', 2], ['computed', 5], ['page', 8], ['computed', 6]]);
    }
  });

  it('half a mark hides nothing', async () => {
    const page = 'indexOf("{{") {% {# {* a @* b #* c <#-- {{/* {{!-- {% comment %} /** @param {*} a */<img src="a.png">/** @param {*} b */';
    expect(await uses(page)).toEqual([['a.png', 'page', 1]]);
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

  it('a partial counts anywhere inside the braces, once for each pair of them', async () => {
    const calls = ['{{ with partial "x" . }}', '{{ $v := partial "x" . }}', '{{ return (partial "x" .) }}', '{{- $a = partialCached `x` . -}}', '{{ dict "a" 1 | partial "x" }}', '{{ if and .A (partial $n .) }}', '{{ partial "a" (dict "b" (partial "c" .)) }}', '{{ range\n  partial "x" . }}'];
    expect(await tags(calls.join('\n'))).toEqual(calls);
  });

  it('a partial counts by the name of its function too, and with a name from a value', async () => {
    const calls = ['{{ partials.Include "x" . }}', '{{ $v := partials.Include `x` . }}', '{{ partial .Name . }}', '{{- with partial .Params.name . -}}', '{{ partials.Include .Name . }}', '{{ partials.IncludeCached "x" . }}'];
    expect(await tags(calls.join('\n'))).toEqual(calls);
    expect(await tags('{{ partial.name }}{{ .partial .x }}{{ $partial .x }}{{ include "a" . }}{{ import "a" }}{{ partials.Exclude "a" }}{{ partials.Included "a" }}{{ "partials.Include .x" }}')).toEqual([]);
  });

  it('a partial in a string or a comment of the template, or as a field, is no use', async () => {
    expect(await tags('{{ "partial \\"x\\"" }}{{ `partial "x"` }}{{ f \'partial "x"\' }}{{ `{{ partial "x" . }}` }}{{/* partial "x" */}}{{- /* {{ partial "x" . }} */ -}}')).toEqual([]);
    expect(await tags('{{ .partial "x" }}{{ $a.partial "x" }}{{ $partial "x" }}{{ my-partial "x" }}{{ partials "x" }}{{ with template "x" }}{{ x block "y" }}')).toEqual([]);
    expect(await tags('{{ "it\'s" }}{{ don\'t }}{{ partial "x" . }}')).toEqual(['{{ partial "x" . }}']);
  });

  it('braces that never closed do not take in the tag after them', async () => {
    expect(await uses('a {{ b\n{{ partial "x" . }}\r{{ with partial "y" . }}')).toEqual([['{{ partial "x" . }}', 'computed', 2], ['{{ with partial "y" . }}', 'computed', 3]]);
  });

  it('a tag in a comment of the template is no use', async () => {
    expect(await tags('{# {% include "a" %} #}{% comment %}{% include "b" %}{% endcomment %}{% include "c" %}')).toEqual(['{% include "c" %}']);
  });

  it('each attribute of Thymeleaf, its value read as written in HTML and on its own line', async () => {
    expect(await uses('<div TH:Replace="~{a :: b}"></div>\n<p th:insert="&#126;{c}" th:include=d></p>\n<i th:replace=""></i><!-- th:replace="e" --><b th:text="${f}" data-x="th:replace">th:insert="g"</b>')).toEqual([['~{a :: b}', 'computed', 1], ['~{c}', 'computed', 2], ['d', 'computed', 2]]);
  });

  it('the attributes of Thymeleaf written as data attributes count too', async () => {
    expect(await uses('<div data-th-replace="~{a :: b}"></div>\n<p DATA-TH-INSERT="c" data-th-include="d" data-th-text="e" th-replace="f"></p>')).toEqual([['~{a :: b}', 'computed', 1], ['c', 'computed', 2], ['d', 'computed', 2]]);
  });

  it('a template that ends in the middle of a tag gives no use for that tag, and a `<` inside a tag of the template hides nothing', async () => {
    expect(await tags('<img src="x.png" {% if a %}')).toEqual([]);
    expect(await tags('{% if a <b %}<img src="x.png">')).toEqual(['x.png']);
  });

  const LONG = {
    '50 000 signs on one line': '<img src="{{ x }}.png"> {% include "a" %} {{ with partial "b" . }} '.repeat(16_700),
    'a sign nobody closes, then 1 MB': `{{ partial "a" ${'x "y '.repeat(200_000)}`,
    'a sign that closes after 1 MB': `{{ partial "a" ${'x "y '.repeat(200_000)}}}`,
    '100 000 braces': '{'.repeat(100_000),
    '100 000 braces that close at the end': `${'{'.repeat(100_000)}}}`,
    'quotes with a stroke before each': `{{ "${'\\"'.repeat(200_000)} }}`,
    'each mark many times and no close': '{{/* {{!-- {{-- <%-- <#-- {# {* a @* #* {% comment {% <? '.repeat(10_000),
    'each comment closed': '{{/* a */}}{# b #}{% comment %}c{% endcomment %}<%-- d --%>@* e *@\n'.repeat(10_000),
  };
  for (const [name, page] of Object.entries(LONG)) {
    it(`the marks are searched for in steps that grow with the text: ${name}`, () => {
      const file = { path: 'x.html', content: page };
      // One pass for each mark that opens or closes, twice for what stands between two of them, and one for the lines.
      withinTextSteps(20 * page.length, () => templateTagUses(file, templateParts(page)));
    });
  }

  const BIG = {
    '12 000 signs': (factor) => '<img src="{{ x }}.png"><p>{% include "a" %} {{ partial "b" . }}</p><div th:replace="c"></div>\n'.repeat(3_200 * factor),
    'tags nobody closes': (factor) => `${'{% include {{ partial "a" '.repeat(10_000 * factor)}`,
    'tags that close far away': (factor) => `${'{% include '.repeat(10_000 * factor)}${'x'.repeat(100_000 * factor)}%}${'{% from "a" %}\n'.repeat(2_400 * factor)}`,
  };
  for (const [name, page] of Object.entries(BIG)) {
    it(`a big page is read in linear time: ${name}`, async () => {
      const read = (code) => withParsedFile('x.html', code, (tree) => {
        const { value, steps } = counted(() => withinTreeSteps(tree.rootNode, 20 * code.length, () => htmlExtractor.uses(parsedFile('x.html', code, tree, 'html'))));
        return { value: value.value, steps };
      });
      await assertLinear(() => read(page(1 / 8)), () => read(page(1)));
    });
  }
});

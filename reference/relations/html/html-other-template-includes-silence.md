---
id: html-other-template-includes-silence
language: html
category: dynamic
expectation: silence
cites: "docs/languages/html.md, Pages, templates and files read in part"
---

## Rule

The tags of Go and Hugo and the attributes of Thymeleaf that pull in a file are not followed.

## Files

```html path=t/a.html
{{ template "b" . }}
{{ partial "b.html" . }}
<div th:replace="~{b :: x}"></div>
```

```html path=t/b.html
<p>x</p>
```

## Expect

- silence
- t/a.html:1 answers absent unfollowed
- t/a.html:2 answers absent unfollowed
- t/a.html:3 answers absent unfollowed

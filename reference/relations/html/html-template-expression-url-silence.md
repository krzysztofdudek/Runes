---
id: html-template-expression-url-silence
language: html
category: dynamic
expectation: silence
cites: "docs/languages/html.md, Pages, templates and files read in part"
---

## Rule

An address another tool fills in does not say which file it names.

## Files

```html path=r/app/index.html
<img src="{{ x }}.png">
<img src="<%= x %>">
<img src="{% static 'x.png' %}">
```

```asset path=r/app/x.png
x
```

## Expect

- silence
- r/app/index.html:1 answers absent unfollowed
- r/app/index.html:2 answers absent unfollowed
- r/app/index.html:3 answers absent unfollowed

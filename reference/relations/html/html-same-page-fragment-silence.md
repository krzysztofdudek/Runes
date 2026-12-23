---
id: html-same-page-fragment-silence
language: html
category: usage-site
expectation: silence
cites: "URL 4.4"
---

## Rule

A fragment alone is the page itself.

## Files

```html path=r/app/index.html
<a href="#x">a</a>
<svg><use href="#x"/></svg>
<div id="x"></div>
```

## Expect

- silence

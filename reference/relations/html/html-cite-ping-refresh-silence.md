---
id: html-cite-ping-refresh-silence
language: html
category: usage-site
expectation: silence
cites: "HTML 4.5.7, 4.6.2, 4.2.5.3"
---

## Rule

A cited page, a ping and a refresh are places the page leads to.

## Files

```html path=r/app/index.html
<q cite="../b/p.html">a</q>
<a ping="../b/p.html">a</a>
<meta http-equiv="refresh" content="0; url=../b/p.html">
```

```html path=r/b/p.html
<p>x</p>
```

## Expect

- silence

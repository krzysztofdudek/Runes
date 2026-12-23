---
id: html-anchor-href-silence
language: html
category: usage-site
expectation: silence
cites: "HTML 4.6.2"
---

## Rule

A link to click is navigation, not a dependency.

## Files

```html path=r/app/index.html
<a href="../b/p.html">a</a>
```

```html path=r/b/p.html
<p>x</p>
```

## Expect

- silence

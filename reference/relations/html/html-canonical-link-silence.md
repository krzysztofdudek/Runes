---
id: html-canonical-link-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.6.8.4"
---

## Rule

A canonical link is a hyperlink and loads nothing.

## Files

```html path=r/app/index.html
<link rel="canonical" href="../b/p.html">
```

```html path=r/b/p.html
<p>x</p>
```

## Expect

- silence

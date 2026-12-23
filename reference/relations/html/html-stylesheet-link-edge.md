---
id: html-stylesheet-link-edge
language: html
category: import
expectation: edge
cites: "HTML 4.6.8.23"
---

## Rule

A stylesheet link loads its `href`.

## Files

```html path=r/app/index.html
<link rel="stylesheet" href="../b/s.css">
```

```css path=r/b/s.css
.x { color: red; }
```

## Expect

- r/app/index.html:1 -> node:b

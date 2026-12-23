---
id: html-svg-use-external-edge
language: html
category: import
expectation: edge
cites: "SVG 2, 16.1.5"
---

## Rule

`use` inside `svg` loads the file of its `href`; the fragment names a part of it.

## Files

```html path=r/app/index.html
<svg><use href="../b/s.svg#a"/></svg>
```

```asset path=r/b/s.svg
x
```

## Expect

- r/app/index.html:1 -> node:b

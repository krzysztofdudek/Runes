---
id: html-picture-source-src-ignored-edge
language: html
category: trap
expectation: edge
cites: "HTML 4.8.2"
---

## Rule

Inside `picture` the `src` of a `source` loads nothing.

## Files

```html path=r/app/index.html
<picture><source src="../c/x.png"><img src="../b/y.png"></picture>
```

```asset path=r/c/x.png
x
```

```asset path=r/b/y.png
x
```

## Expect

- r/app/index.html:1 -> node:b

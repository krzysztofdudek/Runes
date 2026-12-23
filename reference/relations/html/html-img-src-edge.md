---
id: html-img-src-edge
language: html
category: import
expectation: edge
cites: "HTML 4.8.3"
---

## Rule

An image loads its `src`.

## Files

```html path=r/app/index.html
<img src="../b/x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b

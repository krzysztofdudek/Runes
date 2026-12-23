---
id: html-input-type-image-edge
language: html
category: import
expectation: edge
cites: "HTML 4.10.5.1.19"
---

## Rule

An image button loads its `src`.

## Files

```html path=r/app/index.html
<input type="image" src="../b/x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b

---
id: html-uppercase-tag-and-attribute-edge
language: html
category: import
expectation: edge
cites: "HTML 13.1.2"
---

## Rule

Names of elements and attributes read the same in capitals.

## Files

```html path=r/app/index.html
<IMG SRC="../b/x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b

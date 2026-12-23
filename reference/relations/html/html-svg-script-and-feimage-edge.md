---
id: html-svg-script-and-feimage-edge
language: html
category: import
expectation: edge
cites: "SVG 2, 16.1.5"
---

## Rule

`feImage` inside `svg` loads its file. A `<script href>` inside `svg` is left out.

## Files

```html path=r/app/index.html
<svg><script href="../b/a.js"></script></svg>
<svg><filter><feImage href="../b/x.png"/></filter></svg>
```

```js path=r/b/a.js
export const a = 1;
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:2 -> node:b

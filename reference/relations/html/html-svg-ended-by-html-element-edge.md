---
id: html-svg-ended-by-html-element-edge
language: html
category: trap
expectation: edge
cites: "HTML 13.2.6.5"
---

## Rule

An `img` or a `div` ends the `svg` it stands in, so it and what follows are HTML again.

## Files

```html path=r/app/index.html
<svg><g><img src="../b/x.png"></g>
<script src="../b/a.js"></script></svg>
<svg><g><div><video src="../b/v.mp4"></video></div></g></svg>
```

```asset path=r/b/x.png
x
```

```asset path=r/b/v.mp4
x
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- r/app/index.html:1 -> node:b
- r/app/index.html:2 -> node:b
- r/app/index.html:3 -> node:b

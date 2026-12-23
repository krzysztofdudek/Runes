---
id: html-svg-script-src-silence
language: html
category: trap
expectation: silence
cites: "SVG 2, 16.2"
---

## Rule

A browser loads nothing for the `src` of a `script` inside `svg`.

## Files

```html path=r/app/index.html
<svg><script src="../b/a.js"></script></svg>
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- silence

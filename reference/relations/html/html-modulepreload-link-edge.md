---
id: html-modulepreload-link-edge
language: html
category: import
expectation: edge
cites: "HTML 4.6.8.12"
---

## Rule

`modulepreload` loads the module it names.

## Files

```html path=r/app/index.html
<link rel="modulepreload" href="../b/a.js">
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- r/app/index.html:1 -> node:b

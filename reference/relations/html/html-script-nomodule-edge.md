---
id: html-script-nomodule-edge
language: html
category: import
expectation: edge
cites: "HTML 4.12.1"
---

## Rule

A `nomodule` script is a file of the page, loaded by browsers that know no modules.

## Files

```html path=r/app/index.html
<script nomodule src="../b/a.js"></script>
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- r/app/index.html:1 -> node:b

---
id: html-module-script-src-edge
language: html
category: import
expectation: edge
cites: "HTML 4.12.1"
---

## Rule

A module script loads the file its `src` names.

## Files

```html path=r/app/index.html
<script type="module" src="../b/a.js"></script>
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- r/app/index.html:1 -> node:b

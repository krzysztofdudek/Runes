---
id: html-module-script-src-without-dot-slash-edge
language: html
category: import
expectation: edge
cites: "HTML 4.12.1"
---

## Rule

The `src` of a module script is an address, not the name of a package.

## Files

```html path=r/app/index.html
<script type="module" src="b/a.js"></script>
```

```js path=r/app/b/a.js
export const a = 1;
```

## Expect

- r/app/index.html:1 -> node:b

---
id: html-script-language-attribute-edge
language: html
category: trap
expectation: edge
cites: "HTML 4.12.1.1"
---

## Rule

Without a `type`, the old `language` decides whether a script runs.

## Files

```html path=r/app/index.html
<script language="vbscript" src="../c/a.js"></script>
<script language="JavaScript1.5" src="../b/a.js"></script>
```

```js path=r/b/a.js
export const a = 1;
```

```js path=r/c/a.js
export const a = 1;
```

## Expect

- r/app/index.html:2 -> node:b

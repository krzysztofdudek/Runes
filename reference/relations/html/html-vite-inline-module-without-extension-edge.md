---
id: html-vite-inline-module-without-extension-edge
language: html
category: import
expectation: edge
cites: "Vite 8"
---

## Rule

Under Vite the rules of a script hold.

## Files

```javascript path=vite.config.js
export default {};
```

```html path=r/app/index.html
<script type="module">
import "../b/a";
</script>
```

```javascript path=r/b/a.js
export const a = 1;
```

## Expect

- r/app/index.html:2 -> node:b

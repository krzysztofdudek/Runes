---
id: html-inline-classic-dynamic-import-edge
language: html
category: dynamic
expectation: edge
cites: "HTML 8.1.5"
---

## Rule

A classic script loads with `import()` as a module does.

## Files

```html path=r/app/index.html
<script>
import("../b/a.js");
</script>
```

```javascript path=r/b/a.js
export const a = 1;
```

## Expect

- r/app/index.html:2 -> node:b

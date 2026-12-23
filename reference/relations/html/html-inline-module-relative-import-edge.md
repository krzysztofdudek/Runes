---
id: html-inline-module-relative-import-edge
language: html
category: import
expectation: edge
cites: "HTML 8.1.5"
---

## Rule

A relative `import` in a module script of a page names that file.

## Files

```html path=r/app/index.html
<script type="module">
import { a } from "../b/a.js";
</script>
```

```javascript path=r/b/a.js
export const a = 1;
```

## Expect

- r/app/index.html:2 -> node:b

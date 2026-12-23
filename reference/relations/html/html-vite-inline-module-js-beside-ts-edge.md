---
id: html-vite-inline-module-js-beside-ts-edge
language: html
category: trap
expectation: edge
cites: "Vite 8"
---

## Rule

Vite takes the very file an `import` names, also where TypeScript takes its `.ts` neighbour.

## Files

```javascript path=vite.config.js
export default {};
```

```html path=r/app/index.html
<script type="module">
import "./t.js";
</script>
```

```javascript path=r/app/t.js owner=js
export const a = 1;
```

```typescript path=r/app/t.ts owner=ts
export const a = 2;
```

## Expect

- r/app/index.html:2 -> node:js

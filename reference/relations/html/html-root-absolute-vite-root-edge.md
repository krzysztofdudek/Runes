---
id: html-root-absolute-vite-root-edge
language: html
category: import
expectation: edge
cites: "Vite, getting started"
---

## Rule

In a Vite project `/src/main.ts` counts from the root of the project.

## Files

```javascript path=vite.config.js
export default {};
```

```html path=index.html
<script type="module" src="/src/main.ts"></script>
```

```typescript path=src/main.ts owner=b
export {};
```

## Expect

- index.html:1 -> node:b

---
id: html-vite-module-src-without-extension-edge
language: html
category: import
expectation: edge
cites: "Vite, features"
---

## Rule

Under Vite the `src` of a module script is found as an `import` is, without its ending.

## Files

```javascript path=vite.config.js
export default {};
```

```html path=index.html
<script type="module" src="/src/main"></script>
```

```typescript path=src/main.ts owner=b
export {};
```

## Expect

- index.html:1 -> node:b

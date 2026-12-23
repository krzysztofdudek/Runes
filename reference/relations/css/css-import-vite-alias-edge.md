---
id: css-import-vite-alias-edge
language: css
category: import
expectation: edge
cites: "Vite 8.4.5"
---

## Rule

An alias of Vite names the folder the address counts from.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { '@': path.resolve(__dirname, './src') } } };
```

```css path=src/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "@/base/a.css";
```

## Expect

r/app/m.css:1 -> node:base

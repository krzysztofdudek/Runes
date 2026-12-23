---
id: css-url-vite-alias-edge
language: css
category: usage-site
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

```asset path=src/img/a.png
x
```

```css path=r/app/m.css
.a { background: url("@/img/a.png") }
```

## Expect

r/app/m.css:1 -> node:img

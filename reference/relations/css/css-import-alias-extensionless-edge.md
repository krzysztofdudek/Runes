---
id: css-import-alias-extensionless-edge
language: css
category: import
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2"
---

## Rule

The target of an alias takes the file with .css added.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { '@': path.resolve(__dirname, './src') } } };
```

```css path=src/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "@/base/a";
```

## Expect

r/app/m.css:1 -> node:base

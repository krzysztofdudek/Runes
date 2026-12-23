---
id: css-import-alias-folder-style-edge
language: css
category: import
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2"
---

## Rule

Only the bundlers read an alias, and both take the style of a folder before its index.css.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { '@': path.resolve(__dirname, './src') } } };
```

```json path=src/lib/package.json
{"style": "css/s.css"}
```

```css path=src/lib/css/s.css
.a { top: 0 }
```

```css path=src/lib/index.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "@/lib";
```

## Expect

r/app/m.css:1 -> node:css

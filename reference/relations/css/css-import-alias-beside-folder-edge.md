---
id: css-import-alias-beside-folder-edge
language: css
category: trap
expectation: edge
cites: "Vite 8.4.5 asks the alias first"
---

## Rule

Under Vite alone an alias goes before a folder of its name beside the sheet.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { 'part': path.resolve(__dirname, './other') } } };
```

```css path=r/app/part/a.css
.a { top: 0 }
```

```css path=other/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "part/a.css";
```

## Expect

r/app/m.css:1 -> node:other

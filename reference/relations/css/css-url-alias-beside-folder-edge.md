---
id: css-url-alias-beside-folder-edge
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

```asset path=r/app/part/i.png
x
```

```asset path=other/i.png
x
```

```css path=r/app/m.css
.a { background: url("part/i.png") }
```

## Expect

r/app/m.css:1 -> node:other

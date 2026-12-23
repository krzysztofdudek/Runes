---
id: css-import-root-absolute-alias-under-vite-edge
language: css
category: trap
expectation: edge
cites: "Vite 8.4.5"
---

## Rule

Vite asks its aliases before its root.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { '/s': path.resolve(__dirname, './other') } } };
```

```css path=s/a.css
.a { top: 0 }
```

```css path=other/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "/s/a.css";
```

## Expect

r/app/m.css:1 -> node:other

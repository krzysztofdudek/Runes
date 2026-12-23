---
id: css-import-root-absolute-public-under-vite-edge
language: css
category: trap
expectation: edge
cites: "Vite 8.4.5, checkPublicFile"
---

## Rule

Vite asks public/ before its root.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { };
```

```css path=styles/a.css
.a { top: 0 }
```

```css path=public/styles/a.css owner=served
.a { top: 0 }
```

```css path=src/m.css
@import "/styles/a.css";
```

## Expect

src/m.css:1 -> node:served

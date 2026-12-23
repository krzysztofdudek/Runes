---
id: css-composes-two-sources-edge
language: css
category: import
expectation: edge
cites: "Vite and webpack, run"
---

## Rule

Each `from` of a list uses its own sheet.

## Files

```css path=r/a/a.module.css
.x { top: 0 }
```

```css path=r/b/b.module.css
.y { top: 0 }
```

```css path=r/app/m.module.css
.c { composes: x from "../a/a.module.css", y from "../b/b.module.css"; }
```

## Expect

r/app/m.module.css:1 -> node:a
r/app/m.module.css:1 -> node:b

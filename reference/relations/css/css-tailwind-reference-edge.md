---
id: css-tailwind-reference-edge
language: css
category: import
expectation: edge
cites: "tailwindcss 4.3.5, at-import.ts"
---

## Rule

`@reference "…"` reads a sheet for its names.

## Files

```css path=r/base/app.css
.x { top: 0 }
```

```css path=r/app/m.css
@reference "../base/app.css";
```

## Expect

r/app/m.css:1 -> node:base

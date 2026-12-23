---
id: less-tailwind-reference-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

`@reference "…"` reads a sheet for its names.

## Files

```css path=r/base/app.css
.x { top: 0 }
```

```less path=r/app/m.less
@reference "../base/app.css";
```

## Expect

r/app/m.less:1 -> node:base

---
id: css-import-directory-index-edge
language: css
category: import
expectation: edge
cites: "postcss-import 17, webpack 5.114.2, esbuild 0.28.2"
---

## Rule

A folder gives its index.css.

## Files

```css path=r/lib/index.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../lib";
```

## Expect

r/app/m.css:1 -> node:lib

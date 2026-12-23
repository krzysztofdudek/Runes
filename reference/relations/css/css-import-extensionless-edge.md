---
id: css-import-extensionless-edge
language: css
category: import
expectation: edge
cites: "postcss-import 17, Vite 8.4.5, webpack 5.114.2, esbuild 0.28.2"
---

## Rule

An address with no ending names the file with .css added.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../base/a";
```

## Expect

r/app/m.css:1 -> node:base

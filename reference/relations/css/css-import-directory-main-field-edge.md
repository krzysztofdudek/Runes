---
id: css-import-directory-main-field-edge
language: css
category: import
expectation: edge
cites: "postcss-import 17, Vite 8.4.5, webpack 5.114.2, esbuild 0.28.2"
---

## Rule

A folder with no index.css gives the stylesheet its main names.

## Files

```json path=r/lib/package.json
{"main": "css/s.css"}
```

```css path=r/lib/css/s.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../lib";
```

## Expect

r/app/m.css:1 -> node:css

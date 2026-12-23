---
id: css-import-file-beats-directory-edge
language: css
category: trap
expectation: edge
cites: "postcss-import 17, Vite 8.4.5, webpack 5.114.2"
---

## Rule

A file with .css added wins over the index.css of a folder of the same name.

## Files

```css path=r/x/both.css
.a { top: 0 }
```

```css path=r/x/both/index.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../x/both";
```

## Expect

r/app/m.css:1 -> node:x

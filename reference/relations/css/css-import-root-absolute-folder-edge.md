---
id: css-import-root-absolute-folder-edge
language: css
category: import
expectation: edge
cites: "webpack 5.114.2; Vite 8.4.5 finds nothing"
---

## Rule

A folder at the root gives its index.css.

## Files

```json path=package.json
{}
```

```css path=styles/index.css
.a { top: 0 }
```

```css path=src/m.css
@import "/styles";
```

## Expect

src/m.css:1 -> node:styles

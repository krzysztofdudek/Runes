---
id: css-import-root-absolute-extensionless-edge
language: css
category: import
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2"
---

## Rule

An address from the root takes the file with .css added, as one beside the sheet does.

## Files

```json path=package.json
{}
```

```css path=styles/a.css
.a { top: 0 }
```

```css path=src/m.css
@import "/styles/a";
```

## Expect

src/m.css:1 -> node:styles

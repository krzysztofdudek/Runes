---
id: css-import-root-absolute-edge
language: css
category: import
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2"
---

## Rule

Without a build tool configuration an address from / starts at the folder of the nearest package.json.

## Files

```json path=package.json
{}
```

```css path=styles/a.css
.a { top: 0 }
```

```css path=src/m.css
@import "/styles/a.css";
```

## Expect

src/m.css:1 -> node:styles

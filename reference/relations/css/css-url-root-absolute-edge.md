---
id: css-url-root-absolute-edge
language: css
category: usage-site
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2"
---

## Rule

An address from / starts at the folder of the nearest package.json.

## Files

```json path=package.json
{}
```

```asset path=img/a.png
x
```

```css path=src/m.css
.a { background: url(/img/a.png) }
```

## Expect

src/m.css:1 -> node:img

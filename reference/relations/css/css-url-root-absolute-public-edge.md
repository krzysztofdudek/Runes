---
id: css-url-root-absolute-public-edge
language: css
category: usage-site
expectation: edge
cites: "Vite 8.4.5"
---

## Rule

Vite serves a file of public/ under /.

## Files

```ts path=vite.config.ts
export default {};
```

```asset path=public/img/a.png
x
```

```css path=src/m.css
.a { background: url(/img/a.png) }
```

## Expect

src/m.css:1 -> node:img

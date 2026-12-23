---
id: css-import-file-vs-package-without-stylesheet-edge
language: css
category: trap
expectation: edge
cites: "postcss-import 17, Vite 8.4.5, webpack 5.114.2, esbuild 0.28.2; Tailwind 4.3.5 finds nothing"
---

## Rule

The package has no stylesheet, so no tool takes another file than the one beside the sheet.

## Files

```json path=packages/ui/package.json
{"name": "ui", "main": "index.js"}
```

```js path=packages/ui/index.js
export {};
```

```css path=r/app/ui.css owner=beside
.a { top: 0 }
```

```css path=r/app/m.css
@import "ui";
```

## Expect

r/app/m.css:1 -> node:beside

---
id: css-import-exact-file-beats-extension-edge
language: css
category: trap
expectation: edge
cites: "postcss-import 17, Vite 8.4.5, webpack 5.114.2"
---

## Rule

The very file of the address wins over the file with .css added.

## Files

```asset path=r/one/a owner=exact
.a { top: 0 }
```

```css path=r/one/a.css
.a { top: 0 }
```

```json path=r/package.json
{}
```

```css path=r/app/m.css
@import "../one/a";
```

## Expect

r/app/m.css:1 -> node:exact

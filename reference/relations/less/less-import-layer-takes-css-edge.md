---
id: less-import-layer-takes-css-edge
language: less
category: trap
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
@import "../lib/x" layer(q);
```

```less path=lib/x.less
.a { top: 0 }
```

```css path=lib/x.css
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/x.css

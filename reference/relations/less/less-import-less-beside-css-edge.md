---
id: less-import-less-beside-css-edge
language: less
category: trap
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
@import "../lib/a";
```

```less path=lib/a.less
.a { top: 0 }
```

```css path=other/a.css
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/a.less

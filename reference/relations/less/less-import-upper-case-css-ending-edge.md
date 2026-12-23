---
id: less-import-upper-case-css-ending-edge
language: less
category: trap
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
@import "../lib/a.CSS";
```

```asset path=lib/a.CSS
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/a.CSS

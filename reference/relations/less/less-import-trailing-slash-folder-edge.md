---
id: less-import-trailing-slash-folder-edge
language: less
category: trap
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
@import "../lib/x/";
```

```less path=lib/x.less
.a { top: 0 }
```

```less path=lib/x/index.less
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:x
app/m.less:1 answers resolved lib/x/index.less

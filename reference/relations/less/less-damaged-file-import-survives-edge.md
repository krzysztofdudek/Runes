---
id: less-damaged-file-import-survives-edge
language: less
category: trap
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
.x {
  a: b;

@import "../lib/a";
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

app/m.less:4 -> node:lib
app/m.less:4 answers resolved lib/a.less

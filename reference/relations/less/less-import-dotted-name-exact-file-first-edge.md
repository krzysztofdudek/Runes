---
id: less-import-dotted-name-exact-file-first-edge
language: less
category: trap
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
@import "../lib/jquery.ui";
```

```asset path=lib/jquery.ui
.a { top: 0 }
```

```less path=lib/jquery.ui.less
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/jquery.ui

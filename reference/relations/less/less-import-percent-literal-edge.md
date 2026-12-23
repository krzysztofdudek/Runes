---
id: less-import-percent-literal-edge
language: less
category: trap
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
@import "x/a%20b";
```

```less path=app/x/a%20b.less
.a { top: 0 }
```

```less path="app/x/a b.less"
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:x
app/m.less:1 answers resolved app/x/a%20b.less

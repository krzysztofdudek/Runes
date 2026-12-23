---
id: less-import-digit-suffix-appends-less-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

Less loads the file an `@import` names.

## Files

```less path=app/m.less
@import "../lib/theme-3.3";
```

```less path=lib/theme-3.3.less
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/theme-3.3.less

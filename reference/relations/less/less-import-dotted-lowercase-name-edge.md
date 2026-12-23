---
id: less-import-dotted-lowercase-name-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

Less loads the file an `@import` names.

## Files

```less path=app/m.less
@import "../lib/jquery.ui";
```

```less path=lib/jquery.ui.less
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/jquery.ui.less

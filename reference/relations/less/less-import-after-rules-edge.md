---
id: less-import-after-rules-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

Less loads the file an `@import` names.

## Files

```less path=app/m.less
.x { a: b }
@import "../lib/a";
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

app/m.less:2 -> node:lib
app/m.less:2 answers resolved lib/a.less

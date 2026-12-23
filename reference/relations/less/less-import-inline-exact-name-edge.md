---
id: less-import-inline-exact-name-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

Less loads the file an `@import` names.

## Files

```less path=app/m.less
@import (inline) "../lib/a.txt";
```

```asset path=lib/a.txt
x
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/a.txt

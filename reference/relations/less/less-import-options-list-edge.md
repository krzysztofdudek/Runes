---
id: less-import-options-list-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

Less loads the file an `@import` names.

## Files

```less path=app/m.less
@import (optional, reference) "../lib/a";
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:lib
app/m.less:1 answers resolved lib/a.less

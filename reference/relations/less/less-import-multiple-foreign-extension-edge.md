---
id: less-import-multiple-foreign-extension-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

Less loads the file an `@import` names.

## Files

```less path=app/m.less
@import (multiple) "../cfg/theme.config";
```

```asset path=cfg/theme.config
.a { top: 0 }
```

## Expect

app/m.less:1 -> node:cfg
app/m.less:1 answers resolved cfg/theme.config

---
id: less-import-node-modules-path-silence
language: less
category: builtin
expectation: silence
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

Nothing of the repository is named.

## Files

```less path=app/m.less
@import "../node_modules/pkg/a";
```

## Expect

silence
app/m.less:1 answers absent outside

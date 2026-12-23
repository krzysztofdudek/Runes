---
id: less-import-remote-silence
language: less
category: builtin
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

Nothing of the repository is named.

## Files

```less path=app/m.less
@import (css) url("https://fonts.example/css?family=A");
```

## Expect

silence
app/m.less:1 answers absent outside

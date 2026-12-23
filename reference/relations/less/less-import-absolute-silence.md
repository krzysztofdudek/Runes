---
id: less-import-absolute-silence
language: less
category: builtin
expectation: silence
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

Nothing of the repository is named.

## Files

```less path=app/m.less
@import "/a.less";
```

```less path=a.less
.a { top: 0 }
```

## Expect

silence
app/m.less:1 answers absent outside

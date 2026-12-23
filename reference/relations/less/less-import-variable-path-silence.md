---
id: less-import-variable-path-silence
language: less
category: dynamic
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

Less works the address out, so nobody can follow it.

## Files

```less path=app/m.less
@import "@{theme}/a.less";
```

## Expect

silence
app/m.less:1 answers absent unfollowed

---
id: less-import-glob-silence
language: less
category: dynamic
expectation: silence
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

Less works the address out, so nobody can follow it.

## Files

```less path=app/m.less
@import "../lib/*.less";
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

silence
app/m.less:1 answers absent unfollowed

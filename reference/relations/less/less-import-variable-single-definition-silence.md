---
id: less-import-variable-single-definition-silence
language: less
category: dynamic
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

Less works the address out, so nobody can follow it.

## Files

```less path=app/m.less
@t: "../lib"; @import "@{t}/a";
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

silence
app/m.less:1 answers absent unfollowed

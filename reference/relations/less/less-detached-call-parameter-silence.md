---
id: less-detached-call-parameter-silence
language: less
category: dynamic
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

Less works the address out, so nobody can follow it.

## Files

```less path=app/m.less
.m(@r) { @r(); }
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

silence

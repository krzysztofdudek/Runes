---
id: less-import-percent-not-decoded-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
@import "../lib/a%20b";
```

```less path="lib/a b.less"
.a { top: 0 }
```

## Expect

silence
app/m.less:1 answers absent unfollowed

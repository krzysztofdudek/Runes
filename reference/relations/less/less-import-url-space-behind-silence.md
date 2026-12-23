---
id: less-import-url-space-behind-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

Without quotes the white space before `)` is part of the name.

## Files

```less path=app/m.less
@import url(../lib/a.less );
```

```less path=lib/a.less
.a { top: 0 }
```

## Expect

silence
app/m.less:1 answers absent unfollowed

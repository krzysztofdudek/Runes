---
id: less-url-escaped-string-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

An address written inside a string is text.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
.x { a: ~"url(../img/a.png)" }
```

## Expect

silence

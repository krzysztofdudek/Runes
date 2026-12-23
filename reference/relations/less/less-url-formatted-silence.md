---
id: less-url-formatted-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

`%()` writes a quoted string, so what it makes of a `url()` is text and nothing loads it.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
.x { a: %("%s", url(../img/a.png)) }
```

## Expect

silence

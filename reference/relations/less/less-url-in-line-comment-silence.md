---
id: less-url-in-line-comment-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A `//` comment holds no address.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
// url(../img/a.png)
.x { a: 1 }
```

## Expect

silence

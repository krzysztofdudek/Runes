---
id: less-url-in-mixin-argument-edge
language: less
category: usage-site
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

An address among the arguments of a mixin call counts.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
.m(@a) { b: @a }
.x { .m(url(../img/a.png)); }
```

## Expect

r/app/m.less:2 -> node:img

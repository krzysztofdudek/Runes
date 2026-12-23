---
id: less-url-in-parameter-default-edge
language: less
category: usage-site
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

An address as the default of a parameter counts.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
.m(@a: url(../img/a.png)) { b: @a }
```

## Expect

r/app/m.less:1 -> node:img

---
id: less-url-in-variable-edge
language: less
category: usage-site
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

An address in a variable counts where it is written.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
@bg: url(../img/a.png);
.x { a: @bg }
```

## Expect

r/app/m.less:1 -> node:img

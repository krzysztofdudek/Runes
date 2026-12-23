---
id: less-url-in-map-edge
language: less
category: usage-site
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

An address in a map counts.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
@m: { a: url(../img/a.png); };
.x { b: @m[a] }
```

## Expect

r/app/m.less:1 -> node:img

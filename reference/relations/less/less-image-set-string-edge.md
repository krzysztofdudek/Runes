---
id: less-image-set-string-edge
language: less
category: usage-site
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

A bare string of image-set() is an address.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
.x { a: image-set("../img/a.png" 1x) }
```

## Expect

r/app/m.less:1 -> node:img

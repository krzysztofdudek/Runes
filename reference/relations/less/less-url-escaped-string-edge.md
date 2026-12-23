---
id: less-url-escaped-string-edge
language: less
category: usage-site
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

Less writes a string behind `~` without its quotes, so one that is a whole `url()` is a `url()` to the tool.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
.x { a: ~"url(../img/a.png)" }
```

## Expect

r/app/m.less:1 -> node:img

---
id: less-url-unquoted-query-edge
language: less
category: usage-site
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

A query and a fragment end the name of the file.

## Files

```asset path=r/font/a.eot
x
```

```less path=r/app/m.less
@font-face { src: url(../font/a.eot?#iefix); }
```

## Expect

r/app/m.less:1 -> node:font

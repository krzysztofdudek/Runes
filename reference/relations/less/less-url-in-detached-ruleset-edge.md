---
id: less-url-in-detached-ruleset-edge
language: less
category: usage-site
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

An address in a detached ruleset counts.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
@d: { .y { b: url(../img/a.png) } };
@d();
```

## Expect

r/app/m.less:1 -> node:img

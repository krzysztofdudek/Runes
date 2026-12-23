---
id: less-url-package-asset-edge
language: less
category: usage-site
expectation: edge
cites: "docs/languages/less.md, Which file the other forms name"
---

## Rule

A package of the repository gives the exact file of its folder.

## Files

```json path=packages/ui/package.json
{"name": "@acme/theme"}
```

```asset path=packages/ui/a.png
x
```

```less path=packages/app/m.less
.x { a: url(~@acme/theme/a.png) }
```

## Expect

packages/app/m.less:1 -> node:ui

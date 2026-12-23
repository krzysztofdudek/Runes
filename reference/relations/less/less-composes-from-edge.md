---
id: less-composes-from-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

`composes … from` uses the sheet it names.

## Files

```css path=r/lib/b.module.css
.y { top: 0 }
```

```less path=r/app/a.module.less
.x { composes: y from "../lib/b.module.css"; }
```

## Expect

r/app/a.module.less:1 -> node:lib

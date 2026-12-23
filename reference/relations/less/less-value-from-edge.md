---
id: less-value-from-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

`@value … from` uses the sheet it names.

## Files

```css path=r/lib/v.css
@value a: red;
```

```less path=r/app/m.module.less
@value a, b from "../lib/v.css";
.x { color: a }
```

## Expect

r/app/m.module.less:1 -> node:lib

---
id: less-value-over-lines-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

Less writes a list over several lines on one, so the tool reads it.

## Files

```css path=r/lib/v.css
@value a: red;
@value b: blue;
```

```less path=r/app/m.module.less
@value a,
  b from "../lib/v.css";
.x { color: a }
```

## Expect

r/app/m.module.less:2 -> node:lib

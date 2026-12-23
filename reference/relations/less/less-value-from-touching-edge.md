---
id: less-value-from-touching-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

Less writes a space between `from` and its address, so the tool reads it.

## Files

```css path=r/lib/v.css
@value a: red;
```

```less path=r/app/m.module.less
@value a from"../lib/v.css";
.x { color: a }
```

## Expect

r/app/m.module.less:1 -> node:lib

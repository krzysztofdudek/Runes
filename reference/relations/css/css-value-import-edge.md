---
id: css-value-import-edge
language: css
category: import
expectation: edge
cites: "postcss-modules-values"
---

## Rule

`@value … from "…"` uses the sheet it names.

## Files

```css path=r/base/v.css
@value a: red;
@value b: blue;
```

```css path=r/app/m.module.css
@value a, b as c from "../base/v.css";
```

## Expect

r/app/m.module.css:1 -> node:base

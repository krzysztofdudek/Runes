---
id: css-value-import-through-name-edge
language: css
category: import
expectation: edge
cites: "postcss-modules-values"
---

## Rule

`from v` reads the address that `@value v: "…"` gives, and the use stands where the `from` does.

## Files

```css path=r/base/v.css
@value a: red;
@value b: blue;
```

```css path=r/app/m.module.css
@value v: "../base/v.css";
@value a from v;
```

## Expect

r/app/m.module.css:2 -> node:base

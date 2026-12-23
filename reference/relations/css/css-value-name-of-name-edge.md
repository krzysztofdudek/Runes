---
id: css-value-name-of-name-edge
language: css
category: import
expectation: edge
cites: "css-loader 7.1.5 and Vite 8.4.5, run"
---

## Rule

An `@value` that names another `@value` holds what that one held where it was written.

## Files

```css path=r/base/v.css
@value a: red;
@value b: blue;
```

```css path=r/other/w.css
@value a: red;
```

```css path=r/app/m.module.css
@value v: "../base/v.css";
@value w: v;
@value v: "../other/w.css";
@value a from w;
```

## Expect

r/app/m.module.css:4 -> node:base

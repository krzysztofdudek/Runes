---
id: css-import-interrupted-by-layer-edge
language: css
category: trap
expectation: edge
cites: "CSS Cascade 5 §6.4.4.2"
---

## Rule

A `@layer` statement between two `@import` drops the second.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/base/b.css
.b { top: 0 }
```

```css path=r/app/m.css
@import "../base/a.css";
@layer q;
@import "../base/b.css";
```

## Expect

r/app/m.css:1 -> node:base

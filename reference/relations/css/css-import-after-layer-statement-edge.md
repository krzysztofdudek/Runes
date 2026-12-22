---
id: css-import-after-layer-statement-edge
language: css
category: import
expectation: edge
cites: "CSS Cascade 5 §6.4.4.2"
---

## Rule

`@charset` and a `@layer` statement may stand before the first `@import`.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@charset "utf-8";
@layer a, b;
@import "../base/a.css";
```

## Expect

r/app/m.css:3 -> node:base

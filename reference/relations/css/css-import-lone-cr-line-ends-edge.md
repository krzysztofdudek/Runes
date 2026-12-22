---
id: css-import-lone-cr-line-ends-edge
language: css
category: import
expectation: edge
cites: "CSS Syntax 3 §3.3"
---

## Rule

A lone CR ends a line.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css eol=cr
/* c */
@import "../base/a.css";
```

## Expect

r/app/m.css:2 -> node:base

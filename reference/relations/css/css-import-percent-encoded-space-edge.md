---
id: css-import-percent-encoded-space-edge
language: css
category: import
expectation: edge
cites: "CSS Syntax 3, URL percent-encoding"
---

## Rule

`%20` is a space of the file name.

## Files

```css path="r/base/a b.css"
.a { top: 0 }
```

```css path=r/app/m.css
@import "../base/a%20b.css";
```

## Expect

r/app/m.css:1 -> node:base

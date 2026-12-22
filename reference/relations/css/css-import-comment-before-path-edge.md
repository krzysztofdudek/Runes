---
id: css-import-comment-before-path-edge
language: css
category: import
expectation: edge
cites: "CSS Syntax 3 §4.3.2"
---

## Rule

A comment between the keyword and the address is no part of either.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import /* c */ "../base/a.css";
```

## Expect

r/app/m.css:1 -> node:base

---
id: css-import-escaped-path-edge
language: css
category: import
expectation: edge
cites: "CSS Syntax 3 §4.3.7"
---

## Rule

A hex escape is read before the file is looked for.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../base/\61 .css";
```

## Expect

r/app/m.css:1 -> node:base

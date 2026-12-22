---
id: css-import-string-relative-edge
language: css
category: import
expectation: edge
cites: "CSS Cascade 5 §2"
---

## Rule

The string of an `@import` is an address read from the folder of the sheet.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../base/a.css";
```

## Expect

r/app/m.css:1 -> node:base

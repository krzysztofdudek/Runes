---
id: css-import-no-semicolon-at-eof-edge
language: css
category: import
expectation: edge
cites: "CSS Syntax 3 §2.2"
---

## Rule

The end of the sheet ends the `@import`.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../base/a.css"
```

## Expect

r/app/m.css:1 -> node:base

---
id: css-import-url-quoted-edge
language: css
category: import
expectation: edge
cites: "CSS Cascade 5 §2"
---

## Rule

`url()` with a quoted string, with spaces inside the parentheses.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import url( "../base/a.css" );
```

## Expect

r/app/m.css:1 -> node:base

---
id: css-import-uppercase-keyword-edge
language: css
category: import
expectation: edge
cites: "CSS Syntax 3 §5.5"
---

## Rule

The keyword and `url` are read in any case.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@IMPORT URL(../base/a.css);
```

## Expect

r/app/m.css:1 -> node:base

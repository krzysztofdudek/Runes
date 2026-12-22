---
id: css-import-src-function-edge
language: css
category: import
expectation: edge
cites: "CSS Values 4 §4.5"
---

## Rule

`src()` with a string names the sheet to import.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import src("../base/a.css");
```

## Expect

r/app/m.css:1 -> node:base

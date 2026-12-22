---
id: css-import-bare-is-relative-edge
language: css
category: import
expectation: edge
cites: "CSS Values 4 §4.5.1"
---

## Rule

A bare address is relative to the sheet, as `./` is.

## Files

```css path=r/app/part/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "part/a.css";
```

## Expect

r/app/m.css:1 -> node:part

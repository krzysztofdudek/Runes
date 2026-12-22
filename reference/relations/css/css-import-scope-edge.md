---
id: css-import-scope-edge
language: css
category: import
expectation: edge
cites: "CSS Cascade 6 §2"
---

## Rule

The grammar reports an error inside `scope(.card)`. It is an error of this `@import`, not of the sheet, and the address is read.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../base/a.css" scope(.card);
```

## Expect

r/app/m.css:1 -> node:base

---
id: css-import-query-and-fragment-edge
language: css
category: import
expectation: edge
cites: "CSS Values 4 §4.5.1"
---

## Rule

`?` and `#` end the name of the file.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../base/a.css?v=1#x";
```

## Expect

r/app/m.css:1 -> node:base

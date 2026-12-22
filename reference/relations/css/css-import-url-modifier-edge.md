---
id: css-import-url-modifier-edge
language: css
category: import
expectation: edge
cites: "CSS Values 5 §4.1.1"
---

## Rule

A url modifier after the string does no harm.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import url("../base/a.css" integrity("sha384-x"));
```

## Expect

r/app/m.css:1 -> node:base

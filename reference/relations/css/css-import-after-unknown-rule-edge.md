---
id: css-import-after-unknown-rule-edge
language: css
category: import
expectation: edge
cites: "CSS Syntax 3 §8"
---

## Rule

A rule the browser does not know is dropped and does not stop a later `@import`.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@foo;
@import "../base/a.css";
```

## Expect

r/app/m.css:2 -> node:base

---
id: css-import-after-tool-rule-edge
language: css
category: import
expectation: edge
cites: "CSS Syntax 3 §8"
---

## Rule

A rule of a tool, such as `@theme`, is unknown to the browser and stops no `@import`.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@theme { --a: b }
@import "../base/a.css";
```

## Expect

r/app/m.css:2 -> node:base

---
id: css-import-after-stray-semicolon-edge
language: css
category: trap
expectation: edge
cites: "CSS Syntax 3 §5.5.1"
---

## Rule

A stray `;` starts a rule that swallows the second `@import`.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/base/b.css
.b { top: 0 }
```

```css path=r/app/m.css
@import "../base/a.css";; @import "../base/b.css";
```

## Expect

r/app/m.css:1 -> node:base

---
id: css-import-missing-semicolon-silence
language: css
category: trap
expectation: silence
cites: "CSS Syntax 3 §5.5.2"
---

## Rule

Without its `;` the `@import` takes the next rule as its rest, and the browser drops both.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../base/a.css"
.a { top: 0 }
```

## Expect

silence

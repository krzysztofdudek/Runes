---
id: css-import-after-style-rule-silence
language: css
category: trap
expectation: silence
cites: "CSS Cascade 5 §2"
---

## Rule

The browser drops an `@import` after a style rule.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
.a { top: 0 }
@import "../base/a.css";
```

## Expect

silence

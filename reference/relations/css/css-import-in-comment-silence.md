---
id: css-import-in-comment-silence
language: css
category: trap
expectation: silence
cites: "CSS Syntax 3 §4.3.2"
---

## Rule

A comment holds no rule.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
/* @import "../base/a.css"; */
```

## Expect

silence

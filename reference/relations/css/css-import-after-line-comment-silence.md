---
id: css-import-after-line-comment-silence
language: css
category: trap
expectation: silence
cites: "CSS Syntax 3 §5.5.3"
---

## Rule

CSS has no `//` comment: it starts a rule that swallows the `@import` and the rule after it.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
// note
@import "../base/a.css";
.a { top: 0 }
```

## Expect

silence

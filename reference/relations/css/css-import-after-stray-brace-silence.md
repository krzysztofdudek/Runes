---
id: css-import-after-stray-brace-silence
language: css
category: trap
expectation: silence
cites: "CSS Syntax 3 §5.5.3"
---

## Rule

A stray `}` starts a rule that swallows the `@import`.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
}
@import "../base/a.css";
.a { top: 0 }
```

## Expect

silence

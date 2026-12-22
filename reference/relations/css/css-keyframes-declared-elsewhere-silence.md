---
id: css-keyframes-declared-elsewhere-silence
language: css
category: trap
expectation: silence
cites: "CSS Animations 1"
---

## Rule

The name of `@keyframes` names no file.

## Files

```css path=r/base/t.css
@keyframes k { to { top: 0 } }
```

```css path=r/app/m.css
.a { animation: k 1s }
```

## Expect

silence

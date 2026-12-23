---
id: css-tailwind-apply-silence
language: css
category: trap
expectation: silence
cites: "research note, 4.1"
---

## Rule

`@apply` names a class, and the sheet does not say which file it comes from.

## Files

```css path=r/base/a.css
.btn { top: 0 }
```

```css path=r/app/m.css
.b { @apply btn; }
```

## Expect

silence

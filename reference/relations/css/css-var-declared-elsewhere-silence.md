---
id: css-var-declared-elsewhere-silence
language: css
category: trap
expectation: silence
cites: "CSS Custom Properties 1"
---

## Rule

The name of a custom property names no file.

## Files

```css path=r/base/t.css
:root { --c: red }
```

```css path=r/app/m.css
.a { color: var(--c) }
```

## Expect

silence

---
id: css-var-from-global-silence
language: css
category: trap
expectation: silence
cites: "Parcel, CSS Modules"
---

## Rule

`var(--x from global)` names no file.

## Files

```css path=r/base/v.css
@value a: red;
@value b: blue;
```

```css path=r/app/m.module.css
.b { color: var(--c from global); }
```

## Expect

silence

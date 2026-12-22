---
id: css-font-family-declared-elsewhere-silence
language: css
category: trap
expectation: silence
cites: "CSS Fonts 4"
---

## Rule

A font family names no file, and the font may be of the system.

## Files

```css path=r/base/t.css
@font-face { font-family: F; src: local(F) }
```

```css path=r/app/m.css
.a { font-family: F }
```

## Expect

silence

---
id: css-import-src-with-var-silence
language: css
category: dynamic
expectation: silence
cites: "CSS Values 4 §4.5"
---

## Rule

`src(var(--x))` names no file the sheet knows.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import src(var(--x));
```

## Expect

silence

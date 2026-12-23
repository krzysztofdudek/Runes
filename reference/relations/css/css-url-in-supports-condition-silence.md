---
id: css-url-in-supports-condition-silence
language: css
category: trap
expectation: silence
cites: "CSS Conditional 3 §6"
---

## Rule

The condition of @supports asks about syntax.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
@supports (background: url(../img/a.png)) { .a { top: 0 } }
```

## Expect

silence

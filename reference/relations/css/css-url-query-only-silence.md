---
id: css-url-query-only-silence
language: css
category: trap
expectation: silence
cites: "CSS Values 4 §4.5.1"
---

## Rule

A query alone names the sheet itself.

## Files

```css path=r/app/m.css
.a { background: url(?x=1) }
```

## Expect

silence

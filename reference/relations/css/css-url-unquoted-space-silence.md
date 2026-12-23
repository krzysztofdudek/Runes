---
id: css-url-unquoted-space-silence
language: css
category: trap
expectation: silence
cites: "CSS Syntax 3 §4.3.6"
---

## Rule

A space inside an address without quotes breaks it, though the reader reports no error.

## Files

```asset path=r/app/a
x
```

```asset path=r/app/b.png
x
```

```css path=r/app/m.css
.a { background: url(a b.png) }
```

## Expect

silence

---
id: css-url-comment-inside-silence
language: css
category: trap
expectation: silence
cites: "CSS Syntax 3 §4.3.6"
---

## Rule

url( holds no comment, so the address is broken.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
.a { background: url(/* c */ "../img/a.png") }
```

## Expect

silence

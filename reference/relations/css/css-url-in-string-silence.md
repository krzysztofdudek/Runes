---
id: css-url-in-string-silence
language: css
category: trap
expectation: silence
cites: "CSS Syntax 3 §4.3.5"
---

## Rule

url() written inside a string is text.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
.a { content: "url(../img/a.png)" }
```

## Expect

silence

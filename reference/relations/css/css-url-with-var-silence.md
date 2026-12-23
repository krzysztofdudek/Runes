---
id: css-url-with-var-silence
language: css
category: dynamic
expectation: silence
cites: "CSS Syntax 3 §4.3.15"
---

## Rule

var() inside url() without quotes makes a broken address.

## Files

```asset path=r/app/a.png
x
```

```css path=r/app/m.css
.a { background: url(var(--x)/a.png) }
```

## Expect

silence

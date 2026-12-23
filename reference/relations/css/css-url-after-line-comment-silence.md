---
id: css-url-after-line-comment-silence
language: css
category: trap
expectation: silence
cites: "CSS Syntax 3 §5.5.5"
---

## Rule

CSS has no // comment: it takes the declaration after it.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
.a { // x
 background: url(../img/a.png); }
```

## Expect

silence

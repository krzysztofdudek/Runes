---
id: css-url-bare-missing-silence
language: css
category: trap
expectation: silence
cites: "webpack 5.114.2"
---

## Rule

A bare address that nothing holds may still be a file beside the sheet.

## Files

```css path=r/app/m.css
.a { background: url(img/none.png) }
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed

---
id: css-url-missing-file-unfollowed-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5"
---

## Rule

A file that is not there may be written by a build.

## Files

```css path=r/app/m.css
.a { background: url(./missing.png) }
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed

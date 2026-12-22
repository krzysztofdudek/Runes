---
id: css-import-missing-file-unfollowed-silence
language: css
category: trap
expectation: silence
cites: "CSS Values 4 §4.5.1"
---

## Rule

A path that names no file is not followed.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "./missing.css";
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed

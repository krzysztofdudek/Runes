---
id: css-import-wrong-case-silence
language: css
category: trap
expectation: silence
cites: "A case sensitive file system"
---

## Rule

A file is found only under the exact case of its name.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../base/A.css";
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed

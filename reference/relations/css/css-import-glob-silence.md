---
id: css-import-glob-silence
language: css
category: dynamic
expectation: silence
cites: "Parcel documentation, globbing specifiers"
---

## Rule

A pattern is not followed.

## Files

```css path=r/app/parts/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "./parts/*.css";
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed

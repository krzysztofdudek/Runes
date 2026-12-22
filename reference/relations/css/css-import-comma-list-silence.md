---
id: css-import-comma-list-silence
language: css
category: trap
expectation: silence
cites: "CSS Cascade 5 §2"
---

## Rule

The browser reads the second string as a condition that is false, and takes neither.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/base/b.css
.b { top: 0 }
```

```css path=r/app/m.css
@import "../base/a.css", "../base/b.css";
```

## Expect

silence

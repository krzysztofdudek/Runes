---
id: css-import-nested-in-media-silence
language: css
category: trap
expectation: silence
cites: "CSS Cascade 5 §2"
---

## Rule

An `@import` counts at the level of the sheet alone.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@media screen {
  @import "../base/a.css";
}
```

## Expect

silence

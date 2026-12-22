---
id: css-import-empty-silence
language: css
category: trap
expectation: silence
cites: "CSS Values 4 §4.5.2"
---

## Rule

An empty address names nothing.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "";
@import url();
```

## Expect

silence

---
id: css-class-same-name-silence
language: css
category: trap
expectation: silence
cites: "Selectors 4"
---

## Rule

A class is declared by the page, not by a sheet.

## Files

```css path=r/base/t.css
.btn { top: 0 }
```

```css path=r/app/m.css
.btn { left: 0 }
```

## Expect

silence

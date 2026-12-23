---
id: css-attribute-selector-path-silence
language: css
category: trap
expectation: silence
cites: "Selectors 4 §6"
---

## Rule

A path in a selector is a value to match.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
a[href="../img/a.png"] { top: 0 }
```

## Expect

silence

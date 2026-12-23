---
id: css-url-fragment-only-silence
language: css
category: trap
expectation: silence
cites: "CSS Values 4 §4.5.1.1"
---

## Rule

url(#g) names an element, even where a file of that name stands beside the sheet.

## Files

```asset path=r/app/#g
x
```

```css path=r/app/m.css
.a { fill: url(#g) }
```

## Expect

silence

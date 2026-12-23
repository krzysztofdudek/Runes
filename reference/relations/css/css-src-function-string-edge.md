---
id: css-src-function-string-edge
language: css
category: usage-site
expectation: edge
cites: "CSS Values 4 §4.5"
---

## Rule

src() takes its address as a string. No browser and no tool reads it today.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
.a { background: src("../img/a.png") }
```

## Expect

r/app/m.css:1 -> node:img

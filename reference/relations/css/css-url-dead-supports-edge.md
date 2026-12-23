---
id: css-url-dead-supports-edge
language: css
category: trap
expectation: edge
cites: "CSS Conditional 3 §6"
---

## Rule

Only the browser knows whether a condition holds, so an address inside it counts.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
@supports (display: nope) { .a { background: url(../img/a.png) } }
```

## Expect

r/app/m.css:1 -> node:img

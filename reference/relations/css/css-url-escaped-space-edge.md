---
id: css-url-escaped-space-edge
language: css
category: usage-site
expectation: edge
cites: "CSS Syntax 3 §4.3.6"
---

## Rule

An escaped space is part of an address without quotes.

## Files

```asset path="r/img/a b.png"
x
```

```css path=r/app/m.css
.a { background: url(../img/a\ b.png) }
```

## Expect

r/app/m.css:1 -> node:img

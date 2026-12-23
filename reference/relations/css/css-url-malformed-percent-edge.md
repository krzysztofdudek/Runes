---
id: css-url-malformed-percent-edge
language: css
category: trap
expectation: edge
cites: "probe 9"
---

## Rule

A % without two hex digits stays as written.

## Files

```asset path=r/img/100%.png
x
```

```css path=r/app/m.css
.a { background: url(../img/100%.png) }
```

## Expect

r/app/m.css:1 -> node:img

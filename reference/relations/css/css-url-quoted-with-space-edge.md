---
id: css-url-quoted-with-space-edge
language: css
category: usage-site
expectation: edge
cites: "CSS Values 4 §4.5"
---

## Rule

Quotes let an address hold a space.

## Files

```asset path="r/img/a b.png"
x
```

```css path=r/app/m.css
.a { background: url("../img/a b.png") }
```

## Expect

r/app/m.css:1 -> node:img

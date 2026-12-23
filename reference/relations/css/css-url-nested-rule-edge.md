---
id: css-url-nested-rule-edge
language: css
category: nested
expectation: edge
cites: "CSS Nesting 1"
---

## Rule

An address in a nested rule counts, on its own line.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
.a {
 @media print {
  &:hover { background: url(../img/a.png) }
 }
}
```

## Expect

r/app/m.css:3 -> node:img

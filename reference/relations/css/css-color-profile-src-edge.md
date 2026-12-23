---
id: css-color-profile-src-edge
language: css
category: usage-site
expectation: edge
cites: "CSS Color 5 §5.3"
---

## Rule

The src of a colour profile is an address. No tool reads it today.

## Files

```asset path=r/color/p.icc
x
```

```css path=r/app/m.css
@color-profile --p { src: url(../color/p.icc) }
```

## Expect

r/app/m.css:1 -> node:color

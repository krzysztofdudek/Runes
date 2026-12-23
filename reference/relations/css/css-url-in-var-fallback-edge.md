---
id: css-url-in-var-fallback-edge
language: css
category: nested
expectation: edge
cites: "CSS Variables 1 §3"
---

## Rule

The fallback of var() is read where it stands.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
.a { background: var(--x, url(../img/a.png)) }
```

## Expect

r/app/m.css:1 -> node:img

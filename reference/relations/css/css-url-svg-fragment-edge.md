---
id: css-url-svg-fragment-edge
language: css
category: usage-site
expectation: edge
cites: "CSS Values 4 §4.5.1.1"
---

## Rule

A fragment names a part of the file, not another file.

## Files

```asset path=r/img/s.svg
x
```

```css path=r/app/m.css
.a { mask: url(../img/s.svg#cart) }
```

## Expect

r/app/m.css:1 -> node:img

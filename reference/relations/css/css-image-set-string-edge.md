---
id: css-image-set-string-edge
language: css
category: usage-site
expectation: edge
cites: "CSS Images 4 §2.4"
---

## Rule

A bare string in image-set() is an address; the string of type() is not.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
.a { background: image-set("../img/a.png" 1x type("image/png")) }
```

## Expect

r/app/m.css:1 -> node:img

---
id: scss-image-set-string-edge
language: scss
category: import
expectation: edge
cites: "css-loader, Vite"
---

## Rule

A bare string of image-set() is an address.

## Files

```scss path=app/m.scss
.a { b: image-set("../img/i.png" 1x); }
```

```asset path=img/i.png
x
```

## Expect

- app/m.scss:1 -> node:img

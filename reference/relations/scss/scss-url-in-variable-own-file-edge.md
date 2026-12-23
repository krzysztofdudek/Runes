---
id: scss-url-in-variable-own-file-edge
language: scss
category: import
expectation: edge
cites: "sass-loader, Vite"
---

## Rule

A url() in a variable counts as one in a property does: from the folder of a file that can be compiled by itself.

## Files

```scss path=app/m.scss
$x: url(../img/i.png);
.u { b: $x; }
```

```asset path=img/i.png
x
```

## Expect

- app/m.scss:1 -> node:img

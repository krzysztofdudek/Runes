---
id: scss-url-own-file-edge
language: scss
category: import
expectation: edge
cites: "sass-loader, Vite"
---

## Rule

A file without a leading _ can be compiled by itself, so its url() counts from its folder.

## Files

```scss path=lib/a.scss
.u { b: url(../img/i.png); }
```

```asset path=img/i.png
x
```

## Expect

- lib/a.scss:1 -> node:img

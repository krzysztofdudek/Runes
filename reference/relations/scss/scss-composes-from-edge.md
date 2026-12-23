---
id: scss-composes-from-edge
language: scss
category: import
expectation: edge
cites: "css-loader, Vite"
---

## Rule

composes in a file without a leading _.

## Files

```scss path=app/m.scss
.a { composes: x from "../lib/b.scss"; }
```

```scss path=lib/b.scss
.x {}
```

## Expect

- app/m.scss:1 -> node:lib

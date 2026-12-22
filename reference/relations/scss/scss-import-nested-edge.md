---
id: scss-import-nested-edge
language: scss
category: nested
expectation: edge
cites: "trial L10a"
---

## Rule

`@import` in a rule loads.

## Files

```scss path=app/m.scss
.p { @import "../lib/a"; }
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:1 -> node:lib

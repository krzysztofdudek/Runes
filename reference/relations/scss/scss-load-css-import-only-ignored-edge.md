---
id: scss-load-css-import-only-ignored-edge
language: scss
category: trap
expectation: edge
cites: "trial V"
---

## Rule

`load-css()` does not look at `.import` files.

## Files

```scss path=app/m.scss
@use "sass:meta";
@include meta.load-css("../lib/a");
```

```scss path=lib/a.scss
```

```scss path=lib/a.import.scss
```

## Expect

- app/m.scss:2 -> node:lib
- app/m.scss:2 answers resolved lib/a.scss

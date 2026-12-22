---
id: scss-load-css-literal-edge
language: scss
category: import
expectation: edge
cites: "trial L16a"
---

## Rule

`meta.load-css()` with a plain string loads.

## Files

```scss path=app/m.scss
@use "sass:meta";
@include meta.load-css("../lib/a");
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:2 -> node:lib

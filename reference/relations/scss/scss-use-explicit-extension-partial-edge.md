---
id: scss-use-explicit-extension-partial-edge
language: scss
category: import
expectation: edge
cites: "trial L04a"
---

## Rule

A written `.scss` still finds the partial.

## Files

```scss path=app/main.scss
@use "../lib/a.scss";
```

```scss path=lib/_a.scss
```

## Expect

- app/main.scss:1 -> node:lib

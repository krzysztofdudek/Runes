---
id: scss-use-ignores-import-only-edge
language: scss
category: trap
expectation: edge
cites: "trial L08b"
---

## Rule

`@use` does not look at `.import` files.

## Files

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.import.scss
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:1 -> node:lib
- app/m.scss:1 answers resolved lib/a.scss

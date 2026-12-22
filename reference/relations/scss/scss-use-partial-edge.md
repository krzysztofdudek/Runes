---
id: scss-use-partial-edge
language: scss
category: import
expectation: edge
cites: "Dart Sass 1.109.0, trial L13a"
---

## Rule

A name is found with `_` before it.

## Files

```scss path=app/main.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
```

## Expect

- app/main.scss:1 -> node:lib

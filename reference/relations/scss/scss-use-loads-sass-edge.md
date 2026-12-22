---
id: scss-use-loads-sass-edge
language: scss
category: import
expectation: edge
cites: "trial L01b"
---

## Rule

A `.sass` file is a target, though Runes does not read it.

## Files

```scss path=app/main.scss
@use "../lib/a";
```

```asset path=lib/_a.sass
```

## Expect

- app/main.scss:1 -> node:lib

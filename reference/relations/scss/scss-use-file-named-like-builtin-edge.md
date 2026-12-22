---
id: scss-use-file-named-like-builtin-edge
language: scss
category: trap
expectation: edge
cites: "trial L12a"
---

## Rule

Only the `sass:` address is built in.

## Files

```scss path=app/main.scss
@use "../lib/math";
```

```scss path=lib/math.scss
```

## Expect

- app/main.scss:1 -> node:lib

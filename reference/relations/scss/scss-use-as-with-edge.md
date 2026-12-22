---
id: scss-use-as-with-edge
language: scss
category: import
expectation: edge
cites: "trial N10"
---

## Rule

`as` and `with` change nothing about the file.

## Files

```scss path=app/main.scss
@use "../lib/a" as n with ($x: 1);
```

```scss path=lib/_a.scss
$x: 0 !default;
```

## Expect

- app/main.scss:1 -> node:lib

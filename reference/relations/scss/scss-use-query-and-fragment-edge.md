---
id: scss-use-query-and-fragment-edge
language: scss
category: import
expectation: edge
cites: "trials L13f, L13g"
---

## Rule

`?` and `#` end the path.

## Files

```scss path=app/main.scss
@use "../lib/a?x=1" as a;
```

```scss path=lib/a.scss
```

## Expect

- app/main.scss:1 -> node:lib

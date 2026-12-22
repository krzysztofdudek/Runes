---
id: scss-use-escape-in-path-edge
language: scss
category: import
expectation: edge
cites: "trials L11l, V"
---

## Rule

Escapes are read before the search.

## Files

```scss path=app/m.scss
@use "../lib/\61" as l;
```

```scss path=lib/_a.scss
```

## Expect

- app/m.scss:1 -> node:lib

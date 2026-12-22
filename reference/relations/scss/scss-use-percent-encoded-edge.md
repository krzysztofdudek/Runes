---
id: scss-use-percent-encoded-edge
language: scss
category: import
expectation: edge
cites: "trials L13e, V"
---

## Rule

The address is a URL: `%61` is `a`.

## Files

```scss path=app/main.scss
@use "../lib/%61" as m;
```

```scss path=lib/a.scss
```

## Expect

- app/main.scss:1 -> node:lib

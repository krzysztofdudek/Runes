---
id: scss-use-index-edge
language: scss
category: import
expectation: edge
cites: "trials L03f, N08b"
---

## Rule

A folder stands for its index file.

## Files

```scss path=app/main.scss
@use "../lib";
```

```scss path=lib/_index.scss
```

## Expect

- app/main.scss:1 -> node:lib

---
id: scss-use-comment-between-edge
language: scss
category: import
expectation: edge
cites: "trial K"
---

## Rule

Comments around the address are comments.

## Files

```scss path=app/main.scss
@use /* "x" */ "../lib/a"; // "y"
```

```scss path=lib/a.scss
```

## Expect

- app/main.scss:1 -> node:lib

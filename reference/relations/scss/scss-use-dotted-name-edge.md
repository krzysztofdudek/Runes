---
id: scss-use-dotted-name-edge
language: scss
category: import
expectation: edge
cites: "trial L04e"
---

## Rule

`.b` is no ending Sass knows.

## Files

```scss path=app/main.scss
@use "../lib/a.b";
```

```scss path=lib/_a.b.scss
```

## Expect

- app/main.scss:1 -> node:lib

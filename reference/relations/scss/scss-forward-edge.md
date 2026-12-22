---
id: scss-forward-edge
language: scss
category: import
expectation: edge
cites: "spec at-rules/forward.md"
---

## Rule

`@forward` loads as `@use` does.

## Files

```scss path=app/_index.scss
@forward "../lib/a";
```

```scss path=lib/_a.scss
```

## Expect

- app/_index.scss:1 -> node:lib

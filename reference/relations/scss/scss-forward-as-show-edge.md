---
id: scss-forward-as-show-edge
language: scss
category: import
expectation: edge
cites: "trial N09h"
---

## Rule

`as` and `show` change nothing about the file.

## Files

```scss path=app/_index.scss
@forward "../lib/a" as p-* show $p-x;
```

```scss path=lib/_a.scss
```

## Expect

- app/_index.scss:1 -> node:lib

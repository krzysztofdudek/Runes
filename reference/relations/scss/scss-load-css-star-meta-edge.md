---
id: scss-load-css-star-meta-edge
language: scss
category: import
expectation: edge
cites: "trial L16h"
---

## Rule

`sass:meta` with no name.

## Files

```scss path=app/m.scss
@use "sass:meta" as *;
@include load-css("../lib/a");
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:2 -> node:lib

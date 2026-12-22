---
id: scss-meta-load-literal-edge
language: scss
category: import
expectation: edge
cites: "trial L16g"
---

## Rule

`meta.load()` loads as `load-css()` does.

## Files

```scss path=app/m.scss
@use "sass:meta";
$l: meta.load("../lib/a");
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:2 -> node:lib

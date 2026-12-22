---
id: scss-load-css-aliased-meta-edge
language: scss
category: import
expectation: edge
cites: "trial M05"
---

## Rule

`sass:meta` under another name.

## Files

```scss path=app/m.scss
@use "sass:meta" as x;
@include x.load-css("../lib/a");
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:2 -> node:lib

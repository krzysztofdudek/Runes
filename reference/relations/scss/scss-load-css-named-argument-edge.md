---
id: scss-load-css-named-argument-edge
language: scss
category: import
expectation: edge
cites: "trial L16i"
---

## Rule

The address may be `$url:`.

## Files

```scss path=app/m.scss
@use "sass:meta";
@include meta.load-css($url: "../lib/a");
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:2 -> node:lib

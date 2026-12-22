---
id: scss-load-css-interpolated-silence
language: scss
category: dynamic
expectation: silence
cites: "trial L16c"
---

## Rule

An interpolated address is unfollowed.

## Files

```scss path=app/m.scss
@use "sass:meta";
@include meta.load-css("../lib/#{$n}");
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:2 answers absent unfollowed
- silence

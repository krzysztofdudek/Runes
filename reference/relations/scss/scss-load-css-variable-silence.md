---
id: scss-load-css-variable-silence
language: scss
category: dynamic
expectation: silence
cites: "trial L16b"
---

## Rule

A computed address is unfollowed.

## Files

```scss path=app/m.scss
@use "sass:meta";
$n: "../lib/a"; @include meta.load-css($n);
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:2 answers absent unfollowed
- silence

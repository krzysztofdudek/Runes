---
id: scss-meta-load-variable-silence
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
$l: meta.load($n);
```

## Expect

- app/m.scss:2 answers absent unfollowed
- silence

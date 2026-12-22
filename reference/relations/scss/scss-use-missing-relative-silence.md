---
id: scss-use-missing-relative-silence
language: scss
category: import
expectation: silence
cites: "trial L02d"
---

## Rule

A path that names nothing is unfollowed.

## Files

```scss path=app/main.scss
@use "../lib/zz";
```

## Expect

- app/main.scss:1 answers absent unfollowed
- silence

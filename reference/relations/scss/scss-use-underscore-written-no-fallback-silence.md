---
id: scss-use-underscore-written-no-fallback-silence
language: scss
category: trap
expectation: silence
cites: "trial L02d"
---

## Rule

A written `_` is not taken away.

## Files

```scss path=app/main.scss
@use "../lib/_a";
```

```scss path=lib/a.scss
```

## Expect

- app/main.scss:1 answers absent unfollowed
- silence

---
id: scss-use-case-mismatch-silence
language: scss
category: trap
expectation: silence
cites: "trial L05a"
---

## Rule

A file is found only under its exact case.

## Files

```scss path=app/main.scss
@use "../lib/A";
```

```scss path=lib/a.scss
```

## Expect

- app/main.scss:1 answers absent unfollowed
- silence

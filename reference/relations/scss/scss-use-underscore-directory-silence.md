---
id: scss-use-underscore-directory-silence
language: scss
category: trap
expectation: silence
cites: "trial L03g"
---

## Rule

Nobody adds `_` before a folder.

## Files

```scss path=app/main.scss
@use "../lib/a";
```

```scss path=lib/_a/_index.scss
```

## Expect

- app/main.scss:1 answers absent unfollowed
- silence

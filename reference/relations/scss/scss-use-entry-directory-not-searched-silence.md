---
id: scss-use-entry-directory-not-searched-silence
language: scss
category: trap
expectation: silence
cites: "trial L07b"
---

## Rule

The folder of the first file is not searched.

## Files

```scss path=app/main.scss
@use "../lib/m";
```

```scss path=lib/m.scss
@use "a";
```

```scss path=app/a.scss
```

## Expect

- app/main.scss:1 -> node:lib
- lib/m.scss:1 answers absent unfollowed
- silence

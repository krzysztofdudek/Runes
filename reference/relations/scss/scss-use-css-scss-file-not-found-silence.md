---
id: scss-use-css-scss-file-not-found-silence
language: scss
category: trap
expectation: silence
cites: "trial V"
---

## Rule

`a.css.scss` is found by its whole name alone.

## Files

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/a.css.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence

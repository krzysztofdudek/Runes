---
id: scss-import-url-function-silence
language: scss
category: trap
expectation: silence
cites: "Semantyka SCSS 39, trial L09b"
---

## Rule

@import url() is plain CSS: the CSS rules look for that file and for .css, never for .scss.

## Files

```scss path=app/m.scss
@import url(../lib/a);
```

```scss path=lib/a.scss
```

## Expect

- silence
- app/m.scss:1 answers absent unfollowed

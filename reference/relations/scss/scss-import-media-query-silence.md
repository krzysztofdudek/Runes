---
id: scss-import-media-query-silence
language: scss
category: trap
expectation: silence
cites: "Semantyka SCSS 40, trial L09h"
---

## Rule

An @import with a media query is plain CSS.

## Files

```scss path=app/m.scss
@import "../lib/a" screen;
```

```scss path=lib/a.scss
```

## Expect

- silence
- app/m.scss:1 answers absent unfollowed

---
id: scss-import-layer-silence
language: scss
category: trap
expectation: silence
cites: "Semantyka SCSS 41, trial L09j"
---

## Rule

An @import with a layer is plain CSS.

## Files

```scss path=app/m.scss
@import "../lib/a" layer(base);
```

```scss path=lib/a.scss
```

## Expect

- silence
- app/m.scss:1 answers absent unfollowed

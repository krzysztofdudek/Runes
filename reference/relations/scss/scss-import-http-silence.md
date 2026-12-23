---
id: scss-import-http-silence
language: scss
category: builtin
expectation: silence
cites: "Semantyka SCSS 42, trials L09d and L09f"
---

## Rule

An address on another host stays in the output and is outside the repository.

## Files

```scss path=app/m.scss
@import "https://x.y/a", "//x.y/b";
```

## Expect

- silence
- app/m.scss:1 answers absent outside

---
id: scss-url-variable-silence
language: scss
category: dynamic
expectation: silence
cites: "Semantyka SCSS 68"
---

## Rule

Sass works the address out.

## Files

```scss path=app/m.scss
.a { b: url($p); }
```

## Expect

- silence
- app/m.scss:1 answers absent unfollowed

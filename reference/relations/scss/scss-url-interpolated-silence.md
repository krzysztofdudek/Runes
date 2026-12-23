---
id: scss-url-interpolated-silence
language: scss
category: dynamic
expectation: silence
cites: "Semantyka SCSS 67"
---

## Rule

Sass works the address out.

## Files

```scss path=app/m.scss
.a { b: url("#{$p}/i.png"); }
```

```asset path=lib/i.png
x
```

## Expect

- silence
- app/m.scss:1 answers absent unfollowed

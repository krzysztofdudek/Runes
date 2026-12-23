---
id: scss-tilde-package-silence
language: scss
category: builtin
expectation: silence
cites: "sass-loader, README"
---

## Rule

A name after ~ that the repository does not hold is outside.

## Files

```scss path=app/m.scss
@use "~bootstrap/scss/bootstrap";
```

```scss path=oth/a.scss
```

## Expect

- app/m.scss:1 answers absent outside
- silence

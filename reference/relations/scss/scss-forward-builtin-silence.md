---
id: scss-forward-builtin-silence
language: scss
category: builtin
expectation: silence
cites: "trials M04, V"
---

## Rule

A module of Sass is outside.

## Files

```scss path=app/m.scss
@forward "sass:math";
```

```scss path=app/math.scss
```

## Expect

- app/m.scss:1 answers absent outside
- silence

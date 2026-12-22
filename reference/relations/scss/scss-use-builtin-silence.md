---
id: scss-use-builtin-silence
language: scss
category: builtin
expectation: silence
cites: "trials L12b, V"
---

## Rule

`sass:math` is a module of Sass.

## Files

```scss path=app/main.scss
@use "sass:math";
```

```scss path=app/math.scss
```

```scss path=lib/math.scss
```

## Expect

- app/main.scss:1 answers absent outside
- silence

---
id: scss-root-absolute-outside-silence
language: scss
category: builtin
expectation: silence
cites: "Dart Sass 1.109.0"
---

## Rule

Without a build tool /a is the root of the disk.

## Files

```scss path=app/m.scss
@use "/styles/a";
```

```scss path=styles/_a.scss
```

## Expect

- app/m.scss:1 answers absent outside
- silence

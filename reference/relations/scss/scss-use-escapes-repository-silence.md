---
id: scss-use-escapes-repository-silence
language: scss
category: builtin
expectation: silence
cites: "Dart Sass spec, modules.md, Loading a Source File"
---

## Rule

A path that climbs out of the repository is outside.

## Files

```scss path=app/main.scss
@use "../../x/a";
```

## Expect

- app/main.scss:1 answers absent outside
- silence

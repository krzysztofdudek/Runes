---
id: scss-external-pkg-url-silence
language: scss
category: builtin
expectation: silence
cites: "trial N15d"
---

## Rule

A pkg: address of a dependency is outside.

## Files

```scss path=app/m.scss
@use "pkg:bootstrap";
```

```json path=package.json
{"dependencies":{"bootstrap":"5"}}
```

## Expect

- app/m.scss:1 answers absent outside
- silence

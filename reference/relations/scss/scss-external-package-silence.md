---
id: scss-external-package-silence
language: scss
category: builtin
expectation: silence
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

A declared dependency is outside.

## Files

```scss path=app/m.scss
@use "bootstrap/scss/bootstrap";
```

```json path=package.json
{"dependencies":{"bootstrap":"5"}}
```

## Expect

- app/m.scss:1 answers absent outside
- silence

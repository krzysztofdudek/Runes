---
id: scss-import-only-file-edge
language: scss
category: import
expectation: edge
cites: "trial L08a"
---

## Rule

`@import` takes the `.import` file.

## Files

```scss path=app/m.scss
@import "../lib/a";
```

```scss path=lib/_a.import.scss
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:1 -> node:lib
- app/m.scss:1 answers resolved lib/_a.import.scss

---
id: scss-import-only-forwards-main-edge
language: scss
category: import
expectation: edge
cites: "trial L08c"
---

## Rule

The `@forward` of a `.import` file finds the main file, not itself.

## Files

```scss path=lib/_a.import.scss
@forward "../src/a";
```

```scss path=src/_a.scss
```

```scss path=src/_a.import.scss
```

## Expect

- lib/_a.import.scss:1 -> node:src
- lib/_a.import.scss:1 answers resolved src/_a.scss

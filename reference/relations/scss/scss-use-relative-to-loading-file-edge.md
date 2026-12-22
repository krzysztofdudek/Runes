---
id: scss-use-relative-to-loading-file-edge
language: scss
category: import
expectation: edge
cites: "trial L07a"
---

## Rule

An address counts from the file that writes it, not from the first one.

## Files

```scss path=app/main.scss
@use "../lib/m";
```

```scss path=lib/m.scss
@use "a";
```

```scss path=lib/a.scss
```

```scss path=app/a.scss
```

## Expect

- app/main.scss:1 -> node:lib
- lib/m.scss:1 answers resolved lib/a.scss

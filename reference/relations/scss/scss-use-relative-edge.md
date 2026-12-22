---
id: scss-use-relative-edge
language: scss
category: import
expectation: edge
cites: "Dart Sass spec, modules.md, Loading a Source File"
---

## Rule

A relative address is joined to the folder of the file that loads.

## Files

```scss path=app/main.scss
@use "../lib/a";
```

```scss path=lib/a.scss
```

## Expect

- app/main.scss:1 -> node:lib

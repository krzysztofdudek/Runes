---
id: scss-use-below-unclosed-rule-edge
language: scss
category: trap
expectation: edge
cites: "the note, section 10.4"
---

## Rule

A load is taken wherever the tree shows it, under an error too.

## Files

```scss path=app/m.scss
@use "../lib/a";
.z { a: b;
```

```scss path=lib/a.scss
```

## Expect

- app/m.scss:1 -> node:lib

---
id: scss-import-list-edge
language: scss
category: import
expectation: edge
cites: "trial L09l"
---

## Rule

Each item of a list is a load.

## Files

```scss path=app/m.scss
@import "../lib/a", '../oth/b';
```

```scss path=lib/_a.scss
```

```scss path=oth/b.scss
```

## Expect

- app/m.scss:1 -> node:lib
- app/m.scss:1 -> node:oth

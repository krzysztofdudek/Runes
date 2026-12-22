---
id: scss-import-in-comment-inside-list-edge
language: scss
category: trap
expectation: edge
cites: "trial M01"
---

## Rule

A commented item is no item.

## Files

```scss path=app/m.scss
@import "../lib/a", /* "../oth/b", */ "../cee/c";
```

```scss path=lib/a.scss
```

```scss path=oth/b.scss
```

```scss path=cee/c.scss
```

## Expect

- app/m.scss:1 -> node:lib
- app/m.scss:1 -> node:cee

---
id: scss-import-mixed-list-edge
language: scss
category: import
expectation: edge
cites: "trial L09l"
---

## Rule

Sass leaves `.css` and `url()` to CSS.

## Files

```scss path=app/m.scss
@import "../lib/a", "../lib/b.css", url(../lib/c);
```

```scss path=lib/a.scss
```

```scss path=lib/b.scss
```

```scss path=lib/c.scss
```

## Expect

- app/m.scss:1 -> node:lib

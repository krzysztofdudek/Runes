---
id: scss-import-css-with-query-edge
language: scss
category: trap
expectation: edge
cites: "trial L09n"
---

## Rule

The text does not end in `.css`, so Sass loads it.

## Files

```scss path=app/m.scss
@import "../lib/a.css?x=1";
```

```css path=lib/a.css
```

## Expect

- app/m.scss:1 -> node:lib

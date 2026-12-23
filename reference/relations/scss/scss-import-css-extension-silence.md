---
id: scss-import-css-extension-silence
language: scss
category: trap
expectation: edge
cites: "Semantyka SCSS 38, trial L09a"
---

## Rule

An @import of an address ending in .css is plain CSS, so it never names the partial or the .scss of that name.

## Files

```scss path=app/m.scss
@import "../lib/a.css";
```

```scss path=lib/a.scss
```

```css path=lib/a.css
```

## Expect

- app/m.scss:1 -> node:lib
- app/m.scss:1 answers resolved lib/a.css

---
id: scss-import-css-in-partial-under-vite-edge
language: scss
category: import
expectation: edge
cites: "Vite 8 with sass-embedded"
---

## Rule

Vite reads a plain @import of a partial from the partial, when its address ends in .css.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
@import "./b.css";
@import url(./b.css) screen;
```

```css path=lib/b.css
```

```css path=app/b.css
```

## Expect

- app/m.scss:1 -> node:lib
- lib/_a.scss:1 answers resolved lib/b.css
- lib/_a.scss:2 answers resolved lib/b.css

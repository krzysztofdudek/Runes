---
id: scss-use-loads-css-edge
language: scss
category: import
expectation: edge
cites: "trial L02b; Sass docs, Loading CSS"
---

## Rule

`@use` loads a `.css` file.

## Files

```scss path=app/main.scss
@use "../lib/a";
```

```css path=lib/a.css
```

## Expect

- app/main.scss:1 -> node:lib

---
id: scss-use-explicit-css-edge
language: scss
category: import
expectation: edge
cites: "trial W 23"
---

## Rule

`@use` with `.css` written loads the file.

## Files

```scss path=app/main.scss
@use "../lib/a.css";
```

```css path=lib/a.css
```

## Expect

- app/main.scss:1 -> node:lib

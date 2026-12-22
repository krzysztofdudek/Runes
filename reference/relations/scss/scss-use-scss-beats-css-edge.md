---
id: scss-use-scss-beats-css-edge
language: scss
category: import
expectation: edge
cites: "trial L01a"
---

## Rule

`.scss` comes before `.css`.

## Files

```scss path=app/main.scss
@use "../lib/a";
```

```scss path=lib/a.scss
```

```css path=lib/a.css
```

## Expect

- app/main.scss:1 -> node:lib
- app/main.scss:1 answers resolved lib/a.scss

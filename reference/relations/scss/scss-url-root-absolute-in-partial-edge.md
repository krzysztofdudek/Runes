---
id: scss-url-root-absolute-in-partial-edge
language: scss
category: import
expectation: edge
cites: "css-loader, Vite"
---

## Rule

An address from the root does not count from a file, so it is the same in a partial.

## Files

```js path=webpack.config.js
module.exports = {};
```

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
.u { b: url(/img/i.png); }
```

```asset path=img/i.png
x
```

```asset path=lib/i.png
x
```

```asset path=app/i.png
x
```

## Expect

- app/m.scss:1 -> node:lib
- lib/_a.scss:1 -> node:img
- lib/_a.scss:1 answers resolved img/i.png

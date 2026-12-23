---
id: scss-webpack-tilde-slash-root-edge
language: scss
category: trap
expectation: edge
cites: "sass-loader 17.2.0"
---

## Rule

webpack reads ~/a from its root, and only then through an alias.

## Files

```js path=webpack.config.js
const path = require("node:path");
module.exports = { resolve: { alias: { "~": path.resolve(__dirname, "src") } } };
```

```scss path=app/m.scss
@use "~/styles/a";
```

```scss path=styles/_a.scss
```

```scss path=src/styles/_a.scss
```

## Expect

- app/m.scss:1 answers resolved styles/_a.scss
- app/m.scss:1 -> node:styles

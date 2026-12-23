---
id: scss-webpack-alias-css-partial-silence
language: scss
category: trap
expectation: silence
cites: "sass-loader 17.2.0"
---

## Rule

Through an alias webpack takes _a.css where Sass takes a.scss.

## Files

```js path=webpack.config.js
const path = require("node:path");
module.exports = { resolve: { alias: { "@": path.resolve(__dirname, "src") } } };
```

```scss path=app/m.scss
@use "@/a";
```

```scss path=src/a.scss
```

```css path=src/_a.css
```

## Expect

- app/m.scss:1 answers ambiguous src/_a.css, src/a.scss
- silence

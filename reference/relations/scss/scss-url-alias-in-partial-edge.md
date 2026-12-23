---
id: scss-url-alias-in-partial-edge
language: scss
category: import
expectation: edge
cites: "css-loader, Vite"
---

## Rule

An alias is the same from every file, a partial too.

## Files

```js path=webpack.config.js
const path = require('node:path');
module.exports = { resolve: { alias: { '@': path.resolve(__dirname, 'x') } } };
```

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
.u { b: url(@/i.png); }
```

```asset path=x/i.png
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
- lib/_a.scss:1 -> node:x
- lib/_a.scss:1 answers resolved x/i.png

---
id: css-import-tilde-alias-under-webpack-edge
language: css
category: import
expectation: edge
cites: "css-loader 7.1.5"
---

## Rule

css-loader takes the ~ off before it asks an alias.

## Files

```js path=webpack.config.js
const path = require('path');
module.exports = { resolve: { alias: { 'x': path.resolve(__dirname, './src/base') } } };
```

```css path=src/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "~x/a.css";
```

## Expect

r/app/m.css:1 -> node:base

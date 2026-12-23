---
id: css-import-root-absolute-alias-under-webpack-edge
language: css
category: trap
expectation: edge
cites: "css-loader 7.1.5, webpack 5.114.2"
---

## Rule

css-loader asks the root before the aliases.

## Files

```js path=webpack.config.js
const path = require('path');
module.exports = { resolve: { alias: { '/s': path.resolve(__dirname, './other') } } };
```

```css path=s/a.css
.a { top: 0 }
```

```css path=other/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "/s/a.css";
```

## Expect

r/app/m.css:1 -> node:s

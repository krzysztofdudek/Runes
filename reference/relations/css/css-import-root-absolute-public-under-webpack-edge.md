---
id: css-import-root-absolute-public-under-webpack-edge
language: css
category: trap
expectation: edge
cites: "webpack 5.114.2"
---

## Rule

webpack never asks public/.

## Files

```js path=webpack.config.js
const path = require('path');
module.exports = { };
```

```css path=styles/a.css
.a { top: 0 }
```

```css path=public/styles/a.css owner=served
.a { top: 0 }
```

```css path=src/m.css
@import "/styles/a.css";
```

## Expect

src/m.css:1 -> node:styles

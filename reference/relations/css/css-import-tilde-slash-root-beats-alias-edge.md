---
id: css-import-tilde-slash-root-beats-alias-edge
language: css
category: trap
expectation: edge
cites: "css-loader 7.1.5"
---

## Rule

css-loader takes the ~ off, so the root comes before an alias for ~.

## Files

```js path=webpack.config.js
const path = require('path');
module.exports = { resolve: { alias: { '~': path.resolve(__dirname, './src') } } };
```

```css path=styles/a.css
.a { top: 0 }
```

```css path=src/styles/a.css owner=aliased
.a { top: 0 }
```

```css path=r/app/m.css
@import "~/styles/a.css";
```

## Expect

r/app/m.css:1 -> node:styles

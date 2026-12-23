---
id: css-import-root-absolute-public-two-tools-edge
language: css
category: import
expectation: edge
cites: "Vite 8.4.5; webpack 5.114.2 finds nothing"
---

## Rule

A second tool that finds no file does not contradict Vite.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { };
```

```js path=webpack.config.js
const path = require('path');
module.exports = { };
```

```css path=public/styles/a.css
.a { top: 0 }
```

```css path=src/m.css
@import "/styles/a.css";
```

## Expect

src/m.css:1 -> node:styles

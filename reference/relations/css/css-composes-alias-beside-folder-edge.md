---
id: css-composes-alias-beside-folder-edge
language: css
category: trap
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2 with css-loader 7.1.5"
---

## Rule

After from, Vite and css-loader both ask an alias before a folder of its name beside the sheet.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { 'part': path.resolve(__dirname, './other') } } };
```

```js path=webpack.config.js
const path = require('path');
module.exports = { resolve: { alias: { 'part': path.resolve(__dirname, './other') } } };
```

```css path=r/app/part/a.css
.x { top: 0 }
```

```css path=other/a.css
.x { top: 0 }
```

```css path=r/app/m.css
.a { composes: x from "part/a.css"; }
```

## Expect

r/app/m.css:1 -> node:other

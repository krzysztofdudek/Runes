---
id: css-url-alias-beside-folder-two-tools-edge
language: css
category: trap
expectation: edge
cites: "Vite 8.4.5, webpack 5.114.2 with css-loader 7.1.5"
---

## Rule

For a url() Vite and webpack both ask an alias before a folder of its name beside the sheet.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { 'part': path.resolve(__dirname, './other') } } };
```

```js path=webpack.config.js
const path = require('path');
module.exports = { resolve: { alias: { 'part': path.resolve(__dirname, './other') } } };
```

```asset path=r/app/part/i.png
x
```

```asset path=other/i.png
x
```

```css path=r/app/m.css
.a { background: url("part/i.png") }
```

## Expect

r/app/m.css:1 -> node:other

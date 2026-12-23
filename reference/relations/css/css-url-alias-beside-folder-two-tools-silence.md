---
id: css-url-alias-beside-folder-two-tools-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5 asks the alias first, webpack 5.114.2 the folder"
---

## Rule

Vite and webpack take two files for a bare address that is both a folder and an alias.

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

silence
r/app/m.css:1 answers ambiguous other/i.png, r/app/part/i.png

---
id: css-import-alias-beside-folder-two-tools-silence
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

```css path=r/app/part/a.css
.a { top: 0 }
```

```css path=other/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "part/a.css";
```

## Expect

silence
r/app/m.css:1 answers ambiguous other/a.css, r/app/part/a.css

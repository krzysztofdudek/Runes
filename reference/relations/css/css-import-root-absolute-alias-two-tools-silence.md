---
id: css-import-root-absolute-alias-two-tools-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5 takes the alias, webpack 5.114.2 the root"
---

## Rule

Two tools configured in one folder take two files.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { '/s': path.resolve(__dirname, './other') } } };
```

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

silence
r/app/m.css:1 answers ambiguous other/a.css, s/a.css

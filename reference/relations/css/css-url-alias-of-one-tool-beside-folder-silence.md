---
id: css-url-alias-of-one-tool-beside-folder-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5, webpack 5.114.2 with css-loader 7.1.5"
---

## Rule

Where only one of the two tools has the alias, the other takes the folder.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { 'part': path.resolve(__dirname, './other') } } };
```

```js path=webpack.config.js
module.exports = {};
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

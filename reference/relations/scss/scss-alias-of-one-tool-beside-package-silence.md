---
id: scss-alias-of-one-tool-beside-package-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8.4.5, webpack 5.114.2 with sass-loader 17.2.0"
---

## Rule

Where only one of the two configured tools has the alias, the other takes the package of that name.

## Files

```json path=package.json
{"workspaces": ["packages/*"]}
```

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { 'ui': path.resolve(__dirname, './other') } } };
```

```js path=webpack.config.js
module.exports = {};
```

```json path=packages/ui/package.json
{"name": "ui"}
```

```scss path=packages/ui/_a.scss
.a { top: 0 }
```

```scss path=other/_a.scss
.a { top: 0 }
```

```scss path=r/app/m.scss
@use "ui/a";
```

## Expect

silence
r/app/m.scss:1 answers ambiguous other/_a.scss, packages/ui/_a.scss

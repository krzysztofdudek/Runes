---
id: scss-webpack-folder-manifest-edge
language: scss
category: import
expectation: edge
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

webpack leads a folder without an index to the sheet its package.json names, before a load path or a package.

## Files

```js path=webpack.config.js
module.exports = {};
```

```scss path=app/m.scss
@use "a";
```

```json path=app/a/package.json
{"style":"main.scss"}
```

```scss path=app/a/main.scss
```

```json path=package.json
{"workspaces":["packages/*"]}
```

```json path=packages/a/package.json
{"name":"a"}
```

```scss path=packages/a/_index.scss
```

## Expect

- app/m.scss:1 answers resolved app/a/main.scss
- app/m.scss:1 -> node:a

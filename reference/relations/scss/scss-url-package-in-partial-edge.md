---
id: scss-url-package-in-partial-edge
language: scss
category: import
expectation: edge
cites: "css-loader"
---

## Rule

A package of the repository is the same from every file, a partial too.

## Files

```js path=webpack.config.js
module.exports = {};
```

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
.u { b: url(~ui/i.png); c: url(ui/i.png); }
```

```json path=packages/ui/package.json
{ "name": "ui" }
```

```asset path=packages/ui/i.png
x
```

```asset path=lib/i.png
x
```

```asset path=app/i.png
x
```

## Expect

- app/m.scss:1 -> node:lib
- lib/_a.scss:1 -> node:ui
- lib/_a.scss:1 answers resolved packages/ui/i.png

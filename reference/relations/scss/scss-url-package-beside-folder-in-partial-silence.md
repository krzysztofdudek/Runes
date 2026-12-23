---
id: scss-url-package-beside-folder-in-partial-silence
language: scss
category: trap
expectation: silence
cites: "css-loader"
---

## Rule

webpack asks the folder of the starting sheet before the package. A folder of that name beside the partial says that one may be there.

## Files

```js path=webpack.config.js
module.exports = {};
```

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
.u { b: url(ui/i.png); }
```

```json path=packages/ui/package.json
{ "name": "ui" }
```

```asset path=packages/ui/i.png
x
```

```asset path=lib/ui/i.png
x
```

## Expect

- app/m.scss:1 -> node:lib
- lib/_a.scss:1 answers absent unfollowed

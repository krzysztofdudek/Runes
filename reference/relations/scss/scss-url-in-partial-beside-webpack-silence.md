---
id: scss-url-in-partial-beside-webpack-silence
language: scss
category: trap
expectation: silence
cites: "Vite 8, webpack 5 with sass-loader"
---

## Rule

Two tools in one folder read a url() of a partial from two places.

## Files

```ts path=vite.config.ts
export default {};
```

```js path=webpack.config.js
module.exports = {};
```

```scss path=app/m.scss
@use "../lib/a";
```

```scss path=lib/_a.scss
.u { b: url(i.png); }
```

```asset path=lib/i.png
x
```

```asset path=app/i.png
x
```

## Expect

- app/m.scss:1 -> node:lib
- lib/_a.scss:1 answers absent unfollowed

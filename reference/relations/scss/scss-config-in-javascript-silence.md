---
id: scss-config-in-javascript-silence
language: scss
category: dynamic
expectation: silence
cites: "Vite 8.4.5"
---

## Rule

A list of load paths that only running tells is not read.

## Files

```js path=vite.config.js
export default { css: { preprocessorOptions: { scss: { loadPaths: dirs() } } } };
```

```scss path=app/m.scss
@use "x";
```

```scss path=lib/_x.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence

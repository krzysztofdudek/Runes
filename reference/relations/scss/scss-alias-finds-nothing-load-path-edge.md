---
id: scss-alias-finds-nothing-load-path-edge
language: scss
category: import
expectation: edge
cites: "Vite 8, webpack 5 with sass-loader"
---

## Rule

An alias that leads to no file does not end the search: the load paths follow.

## Files

```ts path=vite.config.ts
export default { resolve: { alias: { x: "/src/none" } }, css: { preprocessorOptions: { scss: { loadPaths: ["./styles"] } } } };
```

```scss path=app/m.scss
@use "x/a";
```

```scss path=styles/x/_a.scss
```

## Expect

- app/m.scss:1 -> node:x

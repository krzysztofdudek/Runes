---
id: scss-load-path-import-only-edge
language: scss
category: trap
expectation: edge
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

On a load path an @import takes the .import file, under Vite too.

## Files

```ts path=vite.config.ts
export default { css: { preprocessorOptions: { scss: { loadPaths: ["lp"] } } } };
```

```scss path=app/m.scss
@import "a";
```

```scss path=lp/_a.scss
```

```scss path=lp/_a.import.scss
```

## Expect

- app/m.scss:1 answers resolved lp/_a.import.scss
- app/m.scss:1 -> node:lp

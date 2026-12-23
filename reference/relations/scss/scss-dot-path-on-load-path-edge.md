---
id: scss-dot-path-on-load-path-edge
language: scss
category: trap
expectation: edge
cites: "trial L06d"
---

## Rule

Sass tries the load paths for ./a too.

## Files

```ts path=vite.config.ts
export default { css: { preprocessorOptions: { scss: { loadPaths: ["lp"] } } } };
```

```scss path=app/m.scss
@use "./a";
```

```scss path=lp/a.scss
```

## Expect

- app/m.scss:1 -> node:lp

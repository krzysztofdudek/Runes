---
id: scss-vite-load-path-edge
language: scss
category: import
expectation: edge
cites: "Vite 8.4.5; USWDS"
---

## Rule

loadPaths of the Vite configuration, counted from its folder.

## Files

```ts path=vite.config.ts
export default { css: { preprocessorOptions: { scss: { loadPaths: ["./packages"] } } } };
```

```scss path=app/m.scss
@use "uswds/core";
```

```scss path=packages/uswds/core/_index.scss
```

## Expect

- app/m.scss:1 -> node:core

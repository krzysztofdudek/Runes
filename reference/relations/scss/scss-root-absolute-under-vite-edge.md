---
id: scss-root-absolute-under-vite-edge
language: scss
category: import
expectation: edge
cites: "Vite 8.4.5"
---

## Rule

/a starts at the folder of the configuration.

## Files

```ts path=vite.config.ts
export default {};
```

```scss path=app/m.scss
@use "/styles/a";
```

```scss path=styles/_a.scss
```

## Expect

- app/m.scss:1 -> node:styles

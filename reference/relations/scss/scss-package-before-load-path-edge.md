---
id: scss-package-before-load-path-edge
language: scss
category: trap
expectation: edge
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

A package goes before a load path.

## Files

```ts path=vite.config.ts
export default { css: { preprocessorOptions: { scss: { loadPaths: ["lp"] } } } };
```

```scss path=app/m.scss
@use "@x/base/colors";
```

```json path=package.json
{"workspaces":["packages/*"]}
```

```json path=packages/base/package.json
{"name":"@x/base"}
```

```scss path=packages/base/_colors.scss
```

```scss path=lp/@x/base/_colors.scss
```

## Expect

- app/m.scss:1 answers resolved packages/base/_colors.scss
- app/m.scss:1 -> node:base

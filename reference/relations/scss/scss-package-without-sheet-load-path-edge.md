---
id: scss-package-without-sheet-load-path-edge
language: scss
category: trap
expectation: edge
cites: "Vite 8.4.5, sass-loader 17.2.0"
---

## Rule

A package of the repository that has nothing for the path does not end the search.

## Files

```ts path=vite.config.ts
export default { css: { preprocessorOptions: { scss: { loadPaths: ["lp"] } } } };
```

```scss path=app/m.scss
@use "@x/base/colors";
```

```json path=package.json
{"workspaces":["packages/*"],"dependencies":{"@x/base":"workspace:*"}}
```

```json path=packages/base/package.json
{"name":"@x/base"}
```

```scss path=packages/base/_other.scss
```

```scss path=lp/@x/base/_colors.scss
```

## Expect

- app/m.scss:1 answers resolved lp/@x/base/_colors.scss
- app/m.scss:1 -> node:base
